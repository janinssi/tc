<?php

namespace App\Console\Commands;

use App\Services\Worker;
use Illuminate\Console\Command;

class Work extends Command
{
    protected $signature = 'timecapsule:work {--once : Process at most one attempt and exit}';

    protected $description = 'Process queued video generations';

    public function handle(Worker $worker): int
    {
        do {
            $worked = $worker->runOne();
            if (! $worked && ! $this->option('once')) {
                sleep(2);
            }
        } while (! $this->option('once'));

        return self::SUCCESS;
    }
}
