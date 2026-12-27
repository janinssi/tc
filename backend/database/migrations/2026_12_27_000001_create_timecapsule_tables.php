<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** The six core tables of section 06, followed by the supporting tables. PostgreSQL only. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('email')->unique();
            $t->text('password');
            $t->text('locale')->default('en');
            $t->integer('monthly_limit');
            $t->timestampTz('deletion_requested_at')->nullable();
            $t->timestampTz('created_at');
            $t->timestampTz('updated_at');
        });

        Schema::create('media_uploads', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $t->text('kind');
            $t->text('object_key')->unique();
            $t->text('mime_type');
            $t->bigInteger('size_bytes');
            $t->timestampTz('verified_at')->nullable();
            $t->timestampTz('created_at');
            $t->unique(['id', 'user_id']);
        });

        Schema::create('consent_events', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $t->text('purpose');
            $t->text('decision');
            $t->text('policy_version');
            // Voice grants name one sample. No foreign key: history must not change when a file goes.
            $t->uuid('media_upload_id')->nullable();
            $t->timestampTz('occurred_at');
        });

        Schema::create('memory_projects', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $t->text('title');
            $t->text('prompt_text');
            $t->uuid('photo_upload_id');
            $t->uuid('voice_reference_id')->nullable();
            $t->uuid('prompt_upload_id')->nullable();
            $t->text('prompt_transcript')->nullable();
            $t->text('speaker_hint')->nullable();
            $t->timestampTz('rights_confirmed_at');
            $t->timestampTz('created_at');
            $t->timestampTz('deletion_requested_at')->nullable();
            $t->unique(['id', 'user_id']);
            // Composite keys: a project can only point at its owner's files.
            foreach (['photo_upload_id', 'voice_reference_id', 'prompt_upload_id'] as $column) {
                $t->foreign([$column, 'user_id'])->references(['id', 'user_id'])->on('media_uploads');
            }
        });

        Schema::create('video_generations', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->uuid('user_id');
            $t->uuid('memory_project_id');
            $t->smallInteger('attempt_no');
            $t->foreignId('ai_consent_id')->constrained('consent_events')->cascadeOnDelete();
            $t->foreignId('voice_consent_id')->nullable()->constrained('consent_events')->cascadeOnDelete();
            $t->uuid('idempotency_key');
            $t->text('request_fingerprint');
            $t->text('prompt_snapshot');
            $t->text('script_text')->nullable();
            $t->text('speech_key')->nullable();
            $t->jsonb('stage_details')->nullable();
            $t->text('status');
            $t->integer('duration_seconds')->nullable();
            $t->text('video_key')->nullable();
            $t->text('poster_key')->nullable();
            $t->timestampTz('selected_at')->nullable();
            $t->text('failure_code')->nullable();
            $t->timestampTz('created_at');
            $t->timestampTz('updated_at');
            $t->foreign(['memory_project_id', 'user_id'])->references(['id', 'user_id'])->on('memory_projects')->cascadeOnDelete();
            $t->unique(['user_id', 'idempotency_key']);
            $t->unique(['memory_project_id', 'attempt_no']);
        });

        Schema::create('usage_entries', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            // Outlives a deleted project, so deleting never refunds a used credit.
            $t->uuid('video_generation_id')->nullable()->unique();
            $t->decimal('reserved_usd', 10, 4);
            $t->decimal('billed_usd', 10, 4)->nullable();
            $t->text('credit_state');
            $t->timestampTz('created_at');
            $t->foreign('video_generation_id')->references('id')->on('video_generations')->nullOnDelete();
        });

        $checks = [
            'users' => ["locale IN ('en','de')"],
            'media_uploads' => ["kind IN ('photo','voice_reference','spoken_prompt')"],
            'consent_events' => ["purpose IN ('storage','ai_processing','voice_synthesis')", "decision IN ('grant','withdraw')"],
            'video_generations' => [
                'attempt_no BETWEEN 1 AND 5',
                "status IN ('queued','preparing','submitted','reconciling','ingesting','ready','failed','cancelled')",
                "selected_at IS NULL OR (status = 'ready' AND coalesce(video_key,'') <> '')",
            ],
            'usage_entries' => ["credit_state IN ('reserved','used','released')"],
        ];
        foreach ($checks as $table => $rules) {
            foreach ($rules as $i => $rule) {
                DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_check_{$i} CHECK ({$rule})");
            }
        }
        DB::statement('CREATE UNIQUE INDEX one_selected_video_per_project ON video_generations (memory_project_id) WHERE selected_at IS NOT NULL');
        DB::statement("CREATE UNIQUE INDEX one_active_attempt_per_project ON video_generations (memory_project_id) WHERE status IN ('queued','preparing','submitted','reconciling','ingesting')");

        Schema::create('content_reports', function (Blueprint $t) {
            $t->id();
            $t->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $t->uuid('video_generation_id');
            $t->text('reason');
            $t->timestampTz('created_at');
        });
        Schema::create('account_deletions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->text('status');
            $t->timestampTz('created_at');
        });
        Schema::create('personal_access_tokens', function (Blueprint $t) {
            $t->id();
            $t->uuidMorphs('tokenable');
            $t->text('name');
            $t->string('token', 64)->unique();
            $t->text('abilities')->nullable();
            $t->timestamp('last_used_at')->nullable();
            $t->timestamp('expires_at')->nullable()->index();
            $t->timestamps();
        });
        Schema::create('password_reset_tokens', function (Blueprint $t) {
            $t->string('email')->primary();
            $t->string('token');
            $t->timestamp('created_at')->nullable();
        });
        Schema::create('cache', function (Blueprint $t) {
            $t->string('key')->primary();
            $t->mediumText('value');
            $t->bigInteger('expiration')->index();
        });
        Schema::create('cache_locks', function (Blueprint $t) {
            $t->string('key')->primary();
            $t->string('owner');
            $t->bigInteger('expiration')->index();
        });
    }

    public function down(): void
    {
        foreach (['cache_locks', 'cache', 'password_reset_tokens', 'personal_access_tokens', 'account_deletions', 'content_reports',
            'usage_entries', 'video_generations', 'memory_projects', 'consent_events', 'media_uploads', 'users'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
