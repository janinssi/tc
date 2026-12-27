<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\ConsentController;
use App\Http\Controllers\Api\MediaController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\VideoController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('register', [AccountController::class, 'register']);
        Route::post('sessions', [AccountController::class, 'signIn']);
        Route::post('forgot-password', [AccountController::class, 'forgotPassword']);
        Route::post('reset-password', [AccountController::class, 'resetPassword']);
    });
    Route::get('account-deletion/{receipt}', [AccountController::class, 'deletionStatus'])->whereUuid('receipt');

    Route::middleware('signed')->group(function () {
        Route::put('media/{upload}', [MediaController::class, 'put'])->whereUuid('upload')->name('media.put');
        Route::get('media/{path}', [MediaController::class, 'get'])->where('path', '.*')->name('media.get');
    });

    Route::middleware(['auth:sanctum', 'throttle:240,1'])->group(function () {
        Route::delete('sessions/current', [AccountController::class, 'signOut']);
        Route::get('profile', [AccountController::class, 'profile']);
        Route::patch('profile', [AccountController::class, 'updateProfile']);
        Route::delete('account', [AccountController::class, 'destroy']);
        Route::get('usage', [AccountController::class, 'usage']);

        Route::get('consent-events', [ConsentController::class, 'index']);
        Route::post('consent-events', [ConsentController::class, 'store']);

        Route::post('media-uploads/presign', [MediaController::class, 'presign']);
        Route::post('media-uploads/{id}/transcription', [MediaController::class, 'transcription'])->whereUuid('id');

        Route::get('memory-projects', [ProjectController::class, 'index']);
        Route::post('memory-projects', [ProjectController::class, 'store']);
        Route::prefix('memory-projects/{id}')->whereUuid('id')->group(function () {
            Route::get('/', [ProjectController::class, 'show']);
            Route::patch('/', [ProjectController::class, 'update']);
            Route::delete('/', [ProjectController::class, 'destroy']);
            Route::get('video-generations', [ProjectController::class, 'attempts']);
            Route::post('video-generations', [ProjectController::class, 'storeAttempt']);
            Route::put('selection', [ProjectController::class, 'select']);
        });

        Route::get('memories', [VideoController::class, 'memories']);
        Route::get('video-generations/{id}/video', [VideoController::class, 'show'])->whereUuid('id');
        Route::post('video-generations/{id}/reports', [VideoController::class, 'report'])->whereUuid('id');
    });
});
