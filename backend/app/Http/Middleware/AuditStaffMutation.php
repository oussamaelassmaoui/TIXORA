<?php
namespace App\Http\Middleware;
use App\Services\SecurityAudit;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Illuminate\Validation\ValidationException;

final class AuditStaffMutation
{
    public function handle(Request $request, Closure $next): Response {
        if(!in_array($request->method(),['POST','PUT','PATCH','DELETE'],true)||!$request->is('api/admin/*'))return $next($request);
        $route=$request->route();
        $action=$request->method().' '.($route?->uri()??'api/admin');
        $id=$route?->parameter('id');
        $target=is_string($id)&&preg_match('/^(?:[0-9a-fA-F-]{36}|[a-z0-9_]{1,20})$/D',$id)?$id:null;
        try {
            $response=$next($request);
            // A scan with result invalid/used still returns 200; keep outcome without code.
            if($route?->uri()==='api/admin/check-in'&&method_exists($response,'getData')){
                $result=$response->getData(true)['result']??null;
                if(in_array($result,['valid','used','invalid'],true))$action.=' '.$result;
            }
            if($route?->uri()==='api/admin/offline-scan/{id}/sync'&&method_exists($response,'getData')){
                $results=$response->getData(true)['results']??[];
                foreach($results as $item)if(in_array($item['result']??null,['used','invalid'],true)){$action.=' conflicts';break;}
            }
            SecurityAudit::record($request->user()?->id,$action,$response->getStatusCode(),$target);
            return $response;
        }catch(\Throwable $e){
            $status=$e instanceof HttpExceptionInterface?$e->getStatusCode():($e instanceof ValidationException?422:($e instanceof \Illuminate\Auth\Access\AuthorizationException?403:500));
            SecurityAudit::record($request->user()?->id,$action,$status,$target);
            throw $e;
        }
    }
}
