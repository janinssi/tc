<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The cloned voice of a sample, so one sample is paid for once.
        Schema::table('media_uploads', fn (Blueprint $table) => $table->string('provider_voice_id')->nullable());
    }

    public function down(): void
    {
        Schema::table('media_uploads', fn (Blueprint $table) => $table->dropColumn('provider_voice_id'));
    }
};
