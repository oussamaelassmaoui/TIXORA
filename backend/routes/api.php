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
Route::post('/orders', [C::class,'reserve'])->middleware('throttle:public-reservations');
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
    Route::controller(\App\Http\Controllers\CustomerNotificationController::class)->prefix('notifications')->group(function(){
        Route::get('/','index')->middleware('throttle:60,1');
        Route::get('/count','count')->middleware('throttle:60,1');
        Route::post('/read','read')->middleware('throttle:60,1');
        Route::post('/read-all','readAll')->middleware('throttle:20,1');
        Route::post('/dismiss','dismiss')->middleware('throttle:60,1');
        Route::post('/dismiss-all','dismissAll')->middleware('throttle:20,1');
        Route::get('/push','pushConfig')->middleware('throttle:30,1');
        Route::post('/push/preview','pushPreview')->middleware('throttle:30,1');
        Route::post('/push/subscribe','subscribe')->middleware('throttle:10,1');
        Route::post('/push/unsubscribe','unsubscribe')->middleware('throttle:10,1');
    });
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
        Route::get('/admin/offline-scan/events',[\App\Http\Controllers\OfflineScannerController::class,'events']);
        Route::post('/admin/offline-scan/prepare',[\App\Http\Controllers\OfflineScannerController::class,'prepare'])->middleware('throttle:10,1');
        Route::post('/admin/offline-scan/{id}/sync',[\App\Http\Controllers\OfflineScannerController::class,'sync'])->whereUuid('id');
        Route::post('/admin/offline-scan/{id}/close',[\App\Http\Controllers\OfflineScannerController::class,'close'])->whereUuid('id');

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

// Private events are never included in public event routes.
Route::middleware(['auth:sanctum','throttle:120,1',\App\Http\Middleware\AuditStaffMutation::class,'can:eventora-private-manage'])->prefix('admin/private-events')->controller(\App\Http\Controllers\PrivateEventController::class)->group(function(){
 Route::get('/','index');Route::post('/','create');
 Route::get('/{id}','show')->whereUuid('id');Route::put('/{id}','edit')->whereUuid('id');
 Route::post('/{id}/sheet','sheet')->whereUuid('id')->middleware('throttle:10,1');
 Route::post('/{id}/guests','import')->whereUuid('id');
 Route::put('/{id}/guests/{guest}','guest')->whereUuid(['id','guest']);
 Route::post('/{id}/guests/{guest}/revoke','revoke')->whereUuid(['id','guest']);
 Route::post('/{id}/payment','payment')->whereUuid('id');Route::post('/{id}/issue','issue')->whereUuid('id');
 Route::post('/{id}/design','design')->whereUuid('id');
 Route::post('/{id}/assign','assign')->whereUuid('id');Route::post('/{id}/status','status')->whereUuid('id');Route::post('/{id}/reopen','reopen')->whereUuid('id');
 Route::get('/{id}/preview/pdf','preview')->whereUuid('id')->middleware('throttle:20,1');
 Route::get('/{id}/guests/{guest}/pdf','pdf')->whereUuid(['id','guest'])->middleware('throttle:30,1');
 Route::get('/{id}/batch/{page}/pdf','batch')->whereUuid('id')->whereNumber('page')->middleware('throttle:10,1');
 Route::post('/{id}/guests/{guest}/email','email')->whereUuid(['id','guest'])->middleware('throttle:20,1');
});
Route::middleware(['auth:sanctum','throttle:120,1',\App\Http\Middleware\AuditStaffMutation::class,'can:eventora-operate'])->prefix('admin/private-scan')->controller(\App\Http\Controllers\PrivateEventController::class)->group(function(){
 Route::get('/','scanEvents');Route::post('/{id}','scan')->whereUuid('id');
});


// Private business module and capability-token RSVP, not part of public catalogue.
Route::post('/private-rsvp',[\App\Http\Controllers\PrivateBusinessController::class,'rsvp'])->middleware('throttle:12,1');
Route::middleware(['auth:sanctum','throttle:120,1',\App\Http\Middleware\AuditStaffMutation::class,'can:eventora-private-manage'])->prefix('admin/private-business/{id}')->controller(\App\Http\Controllers\PrivateBusinessController::class)->where(['id'=>'[0-9a-fA-F-]{36}'])->group(function(){
 Route::get('/','show');
 Route::post('/settings','settings');
 Route::post('/payments/{item}/void','voidPayment')->whereUuid('item');
 Route::post('/expenses','expense');Route::post('/expenses/{item}','expenseStatus')->whereUuid('item');
 Route::post('/tasks','task');Route::post('/tasks/{item}','taskStatus')->whereUuid('item');
 Route::post('/tables','table');Route::post('/seat/{item}','seat')->whereUuid('item');
 Route::post('/rsvp/{item}','rsvpLink')->whereUuid('item');
 Route::post('/logo','logo')->middleware('throttle:20,1');
 Route::post('/templates','template');Route::post('/templates/{item}','applyTemplate')->whereUuid('item');
 Route::post('/documents','document');
 Route::get('/documents/{item}/pdf','documentPdf')->whereUuid('item')->middleware('throttle:20,1');
});
