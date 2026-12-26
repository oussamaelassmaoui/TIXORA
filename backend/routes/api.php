<?php
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\EventoraController as C;
use App\Http\Controllers\CustomerController as Customer;
use App\Http\Controllers\PromoController as Promo;
use App\Http\Controllers\RefundController as Refund;
use App\Http\Controllers\EventCategoryController as EventCategory;
use App\Http\Controllers\FinanceController as Finance;
use App\Http\Controllers\SeatingController as Seating;
use App\Http\Controllers\OrganizerProfileController as OrganizerProfile;

Route::get('/currency-rates',[\App\Http\Controllers\CurrencyController::class,'index'])->middleware('throttle:60,1');
Route::get('/translation-languages',[\App\Http\Controllers\PublicTranslationController::class,'languages'])->middleware('throttle:30,1');
Route::get('/translations/{lang}',[\App\Http\Controllers\PublicTranslationController::class,'index'])->where('lang','[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}')->middleware('throttle:120,1');
Route::get('/health', fn() => ['ok'=>true,'application'=>'TIXORA']);
Route::get('/event-categories',[EventCategory::class,'index'])->middleware('throttle:120,1');
Route::get('/organizers',[OrganizerProfile::class,'index'])->middleware('throttle:120,1');
Route::get('/organizers/{slug}',[OrganizerProfile::class,'show'])->where('slug','[a-z0-9-]{1,64}')->middleware('throttle:120,1');
Route::get('/events', [C::class,'publicEvents'])->middleware('throttle:120,1');
Route::get('/events/{id}/seats',[Seating::class,'publicMap'])->middleware('throttle:60,1');
Route::post('/promo/quote',[Promo::class,'quote'])->middleware('throttle:20,1');
Route::post('/orders', [C::class,'reserve'])->middleware('throttle:8,1');
Route::get('/covers/{name}', [C::class,'cover'])->middleware('throttle:120,1');
Route::post('/orders/{id}/pdf', [C::class,'guestPdf'])->middleware('throttle:10,1');
Route::post('/login', [C::class,'login'])->middleware('throttle:staff-login');
// Separate customer sessions: staff Sanctum tokens cannot authorize customer requests, or vice versa.
Route::prefix('customer')->group(function () {
    Route::post('/request-code',[Customer::class,'requestCode'])->middleware('throttle:20,1');
    Route::post('/verify-code',[Customer::class,'verifyCode'])->middleware('throttle:60,1');
    Route::post('/orders/{id}/refund',[Refund::class,'customerRequest'])->middleware('throttle:15,1');
    Route::post('/orders/{id}/cancel',[Refund::class,'customerCancel'])->middleware('throttle:15,1');
    Route::get('/orders',[Customer::class,'orders'])->middleware('throttle:120,1');
    Route::post('/logout',[Customer::class,'logout'])->middleware('throttle:120,1');
    Route::get('/orders/{id}/pdf',[Customer::class,'pdf'])->middleware('throttle:30,1');
    Route::get('/orders/{id}/tickets/{code}/pdf',[Customer::class,'individualPdf'])->middleware('throttle:30,1');
});
Route::middleware(['auth:sanctum','throttle:120,1',\App\Http\Middleware\AuditStaffMutation::class])->group(function () {
    Route::post('/logout', [C::class,'logout']);
    Route::middleware('can:eventora-operate')->group(function () {
        Route::get('/admin/me', [C::class,'me']);
        Route::get('/admin/check-ins', [C::class,'checkInHistory']);
        Route::post('/admin/check-in', [C::class,'checkIn']);
    });
    Route::middleware('can:eventora-admin')->group(function () {
        Route::get('/admin/security',[C::class,'securityOverview']);
        Route::patch('/admin/finance/{id}/rate',[Finance::class,'rate']);
        Route::post('/admin/finance/{id}/settlements',[Finance::class,'settlement']);
        Route::post('/admin/finance/{id}/settlements/{settlementId}/void',[Finance::class,'voidSettlement']);
        Route::get('/admin/translation-usage',[\App\Http\Controllers\PublicTranslationController::class,'usage']);
        Route::post('/admin/event-categories',[EventCategory::class,'create']);
        Route::put('/admin/event-categories/{id}',[EventCategory::class,'edit'])->where('id','[a-z0-9_]{1,20}');
        Route::patch('/admin/event-categories/{id}/status',[EventCategory::class,'status'])->where('id','[a-z0-9_]{1,20}');
    });
    Route::middleware('can:eventora-organizer')->group(function () {
        Route::get('/admin/organizer-profiles',[OrganizerProfile::class,'adminIndex']);
        Route::post('/admin/organizer-profiles/{id}/multipart',[OrganizerProfile::class,'save'])->whereNumber('id')->middleware('throttle:20,1');
        Route::put('/admin/organizer-profiles/{id}',[OrganizerProfile::class,'save'])->whereNumber('id')->middleware('throttle:20,1');
        Route::get('/admin/events/{id}/seating',[Seating::class,'adminMap']);
        Route::put('/admin/events/{id}/seating',[Seating::class,'configure']);
        Route::patch('/admin/events/{id}/seating/block',[Seating::class,'block']);
        Route::get('/admin/finance',[Finance::class,'index']);
        Route::get('/admin/finance/{id}',[Finance::class,'show']);
        Route::post('/admin/orders/{id}/refund',[Refund::class,'adminRequest']);
        Route::post('/admin/refunds/{id}/confirm',[Refund::class,'confirm']);
        Route::post('/admin/promos',[Promo::class,'create'])->middleware('throttle:20,1');
        Route::patch('/admin/promos/{id}',[Promo::class,'status']);
        Route::post('/admin/staff', [C::class,'addStaff']);
        Route::patch('/admin/staff/{id}', [C::class,'staffStatus']);
        Route::post('/admin/staff/{id}/password', [C::class,'staffPassword'])->middleware('throttle:10,1');
    });
    Route::middleware('can:eventora-manage')->group(function () {
    Route::get('/admin/data', [C::class,'data']);
    Route::post('/admin/events', [C::class,'createEvent']);
    Route::post('/admin/events/{id}/multipart',[C::class,'editEvent'])->middleware('throttle:20,1');
    Route::put('/admin/events/{id}', [C::class,'editEvent']);
    Route::patch('/admin/events/{id}/status', [C::class,'eventStatus']);
    Route::post('/admin/orders/{id}/cash', [C::class,'cash']);
    Route::post('/admin/orders/{id}/cancel', [C::class,'cancel']);
    Route::post('/admin/orders/{id}/ticket-email', [C::class,'ticketEmail'])->middleware('throttle:10,1');
    Route::get('/admin/orders/{id}/pdf', [C::class,'orderPdf']);
    Route::get('/admin/tickets/{code}/pdf', [C::class,'ticketPdf']);
    });
});
