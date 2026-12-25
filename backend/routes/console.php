<?php
use Illuminate\Support\Facades\Artisan;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

Artisan::command('eventora:admin', function () {
    $email = strtolower(trim($this->ask('Admin email')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || User::where('email', $email)->exists()) {
        $this->error('Invalid email or account already exists.'); return 1;
    }
    $password = $this->secret('Password (12 characters minimum)');
    if (!is_string($password) || strlen($password) < 12 || strlen($password) > 72) {
        $this->error('Password must be 12–72 bytes.'); return 1;
    }
    $user = new User(['name' => 'TIXORA Admin', 'email' => $email, 'password' => Hash::make($password)]);
    $user->role = 'admin'; $user->active = true; $user->save();
    $this->info('Admin created.'); return 0;
})->purpose('Create an administrator interactively');

Artisan::command('tixora:expire-seats', function () {
 $this->info('Expired reservations: '.\App\Services\SeatInventory::sweep());
})->purpose('Release expired numbered-seat reservations');
\Illuminate\Support\Facades\Schedule::command('tixora:expire-seats')->everyMinute()->withoutOverlapping();
