<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['service' => 'TimeCapsule API', 'status' => 'ok']));
