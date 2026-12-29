<?php
namespace App\Providers;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use App\Services\EventAccess;
use Illuminate\Support\ServiceProvider;
class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}
    public function boot(): void
    {
        // Keep reservation attempts separate from public catalogue polling.
        RateLimiter::for('public-reservations',fn(Request $r)=>Limit::perMinute(8)->by('reservation-ip:'.$r->ip()));
        RateLimiter::for('staff-login',fn(Request $r)=>[
            Limit::perMinute(30)->by('staff-ip:'.$r->ip()),
            Limit::perMinutes(10,10)->by('staff-account:'.hash('sha256',strtolower(trim(substr(is_string($r->input('email'))?$r->input('email'):'',0,255))))),
        ]);
        Gate::define('eventora-private-manage', fn($user) => in_array($user->role,['admin','manager'],true) && EventAccess::active($user));
        Gate::define('eventora-admin', fn($user) => $user->role === 'admin' && EventAccess::active($user));
        Gate::define('eventora-manage', fn($user) => in_array($user->role,['admin','manager','organizer'],true) && EventAccess::active($user));
        Gate::define('eventora-organizer', fn($user) => in_array($user->role,['admin','organizer'],true) && EventAccess::active($user));
        Gate::define('eventora-operate', fn($user) => in_array($user->role,['admin','manager','scanner','organizer'],true) && EventAccess::active($user));
    }
}
