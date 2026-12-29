<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
final class PrivateFinance {
 public static function paid(string $id): int {return (int)DB::table('private_payments')->where('event_id',$id)->whereNull('voided_at')->sum('amount_cents');}
 public static function ready(object $e): bool {return $e->status==='draft'&&self::paid($e->id)*100 >= (int)$e->price_cents*(int)$e->release_percent;}
 // Table names from legacy files remain accepted until a plan is defined, then every assigned table must exist.
 public static function checkTables(string $id,iterable $guests): void {
  $tables=DB::table('private_tables')->where('event_id',$id)->get()->keyBy(fn($t)=>mb_strtolower($t->name));
  if($tables->isEmpty())return;
  $counts=[];
  foreach($guests as $g){$g=(array)$g;$name=mb_strtolower(trim($g['table_name']??''));if($name==='')continue;
   abort_unless(isset($tables[$name]),422,'Table inconnue : '.$name);
   $counts[$name]=($counts[$name]??0)+(int)$g['places'];
   abort_if($counts[$name]>(int)$tables[$name]->capacity,422,'Capacité de table dépassée.');
  }
 }
}
