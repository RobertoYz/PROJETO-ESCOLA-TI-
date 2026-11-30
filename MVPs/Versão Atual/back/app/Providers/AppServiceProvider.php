<?php

namespace App\Providers;

use App\Services\TermoAceiteService;
use App\Models\Startup;
use App\Models\User;
use App\Policies\EquipePolicy;
use App\Policies\StartupPolicy;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        if ($this->app->isProduction()) {
            $this->app->make(TermoAceiteService::class)->validarConfiguracao();
        }

        Model::preventLazyLoading(! $this->app->isProduction());
        Model::handleLazyLoadingViolationUsing(function ($model, $relation) {
            $class = is_object($model) ? get_class($model) : (string) $model;
            Log::warning("Lazy loading detectado no Model [{$class}] para a relacao [{$relation}].");
        });

        Gate::policy(Startup::class, StartupPolicy::class);
        Gate::policy(User::class, EquipePolicy::class);

        Gate::define('viewHorizon', function (?User $user = null) {
            return app()->environment('local') || ($user && $user->is_admin_global);
        });
    }
}
