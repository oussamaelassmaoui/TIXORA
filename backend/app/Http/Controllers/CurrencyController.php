<?php

namespace App\Http\Controllers;

use App\Services\CurrencyRates;

final class CurrencyController extends Controller
{
    public function index(CurrencyRates $rates)
    {
        return response()->json($rates->snapshot(), 200, ['Cache-Control'=>'no-store']);
    }
}
