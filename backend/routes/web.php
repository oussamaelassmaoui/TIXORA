<?php
use Illuminate\Support\Facades\Route;
Route::get('/', fn() => response()->json(['application'=>'TIXORA','api'=>'/api/health']));
