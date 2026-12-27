<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('timecapsule:cleanup')->everyFiveMinutes()->withoutOverlapping();
Schedule::command('sanctum:prune-expired --hours=24')->daily();
