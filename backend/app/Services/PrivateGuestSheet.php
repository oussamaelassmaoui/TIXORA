<?php
namespace App\Services;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use ZipArchive;
use DOMDocument;
use DOMXPath;

/** Read a bounded sheet, never execute formulas or resolve external XML resources. */
final class PrivateGuestSheet {
 private static function fail(string $message): never {throw ValidationException::withMessages(['file'=>$message]);}
 private static function xml(ZipArchive $zip,string $name): DOMXPath {
  $stat=$zip->statName($name);
  if(!$stat||$stat['size']>4*1024*1024)self::fail('Classeur trop complexe ou invalide.');
  $raw=$zip->getFromName($name);
  if(!is_string($raw)||str_contains($raw,"\0")||!mb_check_encoding($raw,'UTF-8')||preg_match('/<!DOCTYPE|<!ENTITY/i',$raw))self::fail('XML non autorisé.');
  $doc=new DOMDocument();
  if(!@$doc->loadXML($raw,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING))self::fail('Classeur invalide.');
  return new DOMXPath($doc);
 }
 public static function read(UploadedFile $file): array {
  if(!$file->isValid()||$file->getSize()>400*1024)self::fail('Fichier limité à 400 Kio.');
  $ext=strtolower($file->getClientOriginalExtension());
  if($ext==='csv'){
   $raw=file_get_contents($file->getPathname());
   if(!is_string($raw)||!mb_check_encoding($raw,'UTF-8')||str_contains($raw,"\0"))self::fail('Enregistrez le CSV en UTF-8.');
   $raw=preg_replace('/^\xEF\xBB\xBF/','',$raw);
   $f=fopen('php://temp','w+');fwrite($f,$raw);rewind($f);
   $line=fgets($f);rewind($f);
   $delimiter=substr_count($line?:'', ';')>=substr_count($line?:'', ',')?';':',';
   $rows=[];while(($row=fgetcsv($f,0,$delimiter,'"',''))!==false){$rows[]=$row;if(count($rows)>501)self::fail('500 lignes maximum.');}fclose($f);
  }elseif($ext==='xlsx'){
   if(!class_exists(ZipArchive::class)||!class_exists(DOMDocument::class))self::fail('Extensions PHP zip et dom requises pour XLSX. Utilisez CSV UTF-8.');
   $zip=new ZipArchive();
   if($zip->open($file->getPathname(),ZipArchive::RDONLY)!==true)self::fail('Classeur XLSX invalide.');
   try{
    if($zip->numFiles>150)self::fail('Classeur trop complexe.');
    $total=0;for($i=0;$i<$zip->numFiles;$i++){$s=$zip->statIndex($i);$total+=$s['size'];if($total>12*1024*1024)self::fail('Classeur décompressé trop volumineux.');}
    $book=self::xml($zip,'xl/workbook.xml');$sheet=$book->query('//*[local-name()="sheets"]/*[local-name()="sheet"]')->item(0);
    if(!$sheet)self::fail('Aucune feuille.');
    $rid=$sheet->getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
    $rel=self::xml($zip,'xl/_rels/workbook.xml.rels');$target=null;
    foreach($rel->query('//*[local-name()="Relationship"]') as $r)if($r->getAttribute('Id')===$rid&&$r->getAttribute('TargetMode')!=='External')$target=$r->getAttribute('Target');
    if(!is_string($target))self::fail('Feuille non trouvée.');
    $path=str_starts_with($target,'/')?ltrim($target,'/'):'xl/'.$target;
    if(!preg_match('#^xl/worksheets/[A-Za-z0-9_-]+\.xml$#D',$path))self::fail('Chemin de feuille invalide.');
    $shared=[];if($zip->locateName('xl/sharedStrings.xml')!==false){
     $sx=self::xml($zip,'xl/sharedStrings.xml');foreach($sx->query('//*[local-name()="si"]') as $si){$s='';foreach($sx->query('.//*[local-name()="t"]',$si) as $v)$s.=$v->textContent;$shared[]=$s;if(count($shared)>16000)self::fail('Trop de cellules.');}
    }
    $xp=self::xml($zip,$path);$rows=[];
    foreach($xp->query('//*[local-name()="sheetData"]/*[local-name()="row"]') as $rn){
     $row=[];foreach($xp->query('./*[local-name()="c"]',$rn) as $cell){
      if(!preg_match('/^([A-Z]+)[0-9]+$/D',$cell->getAttribute('r'),$m))self::fail('Adresse de cellule invalide.');
      $col=0;foreach(str_split($m[1]) as $c){$col=$col*26+ord($c)-64;if($col>32)self::fail('32 colonnes maximum.');}
      if($xp->query('./*[local-name()="f"]',$cell)->length)self::fail('Les formules ne sont pas acceptées. Collez les valeurs.');
      $v=$xp->query('./*[local-name()="v"]',$cell)->item(0)?->textContent??'';
      if($cell->getAttribute('t')==='s'){$v=$shared[(int)$v]??'';}
      elseif($cell->getAttribute('t')==='inlineStr'){$v='';foreach($xp->query('.//*[local-name()="t"]',$cell) as $part)$v.=$part->textContent;}
      $row[$col-1]=$v;
     }
     if($row){$end=max(array_keys($row));$rows[]=array_map(fn($i)=>$row[$i]??'',range(0,$end));}
     if(count($rows)>501)self::fail('500 lignes maximum.');
    }
   }finally{$zip->close();}
  }else self::fail('Formats acceptés : XLSX ou CSV UTF-8 (pas XLS).');
  $rows=array_values(array_filter(array_map(function($row){
   if(count($row)>32)self::fail('32 colonnes maximum.');
   return array_map(function($v){$v=trim((string)$v);if(mb_strlen($v)>500)self::fail('Cellule trop longue (500 caractères).');return $v;},$row);
  },$rows),fn($row)=>count(array_filter($row,fn($v)=>$v!==''))>0));
  if(count($rows)<2)self::fail('Ajoutez une ligne d’en-têtes et au moins un invité.');
  $headers=array_shift($rows);$width=max(count($headers),...array_map('count',$rows));
  $headers=array_pad($headers,$width,'');
  return ['headers'=>$headers,'rows'=>array_map(fn($r)=>array_pad($r,$width,''),$rows)];
 }
}
