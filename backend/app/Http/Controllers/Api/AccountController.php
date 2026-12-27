<?php

namespace App\Http\Controllers\Api;

use App\Models\User;
use App\Services\Usage;
use App\Support\ApiError;
use App\Support\Present;
use App\Support\Purge;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class AccountController
{
    public function register(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email|max:200',
            'password' => 'required|string|min:8|max:200',
            'locale' => 'required|in:en,de',
        ]);
        $email = Str::lower(trim($data['email']));
        if (User::where('email', $email)->exists()) {
            ApiError::throw('email_taken', 422);
        }
        $user = User::create(['email' => $email, 'password' => $data['password'], 'locale' => $data['locale'], 'monthly_limit' => config('timecapsule.monthly_credits')]);

        return response()->json($this->session($user), 201);
    }

    public function signIn(Request $request)
    {
        $data = $request->validate(['email' => 'required|string', 'password' => 'required|string']);
        $user = User::where('email', Str::lower(trim($data['email'])))->first();
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            ApiError::throw('invalid_credentials', 401);
        }

        return $this->session($user);
    }

    private function session(User $user): array
    {
        return ['token' => $user->createToken('mobile', ['*'], now()->addDays(60))->plainTextToken, 'user' => Present::profile($user)];
    }

    public function signOut(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    public function forgotPassword(Request $request)
    {
        $data = $request->validate(['email' => 'required|email']);
        Password::sendResetLink(['email' => Str::lower($data['email'])]);

        return response()->noContent(); // Same answer whether or not the account exists.
    }

    public function resetPassword(Request $request)
    {
        $data = $request->validate(['email' => 'required|email', 'token' => 'required', 'password' => 'required|min:8|confirmed']);
        $status = Password::reset($data, function (User $user, string $password) {
            $user->forceFill(['password' => $password])->save();
            $user->tokens()->delete();
        });
        if ($status !== Password::PASSWORD_RESET) {
            ApiError::throw('invalid_input', 422);
        }

        return response()->noContent();
    }

    public function profile(Request $request)
    {
        return Present::profile($request->user());
    }

    public function updateProfile(Request $request)
    {
        $request->user()->update($request->validate(['locale' => 'sometimes|in:en,de']));

        return Present::profile($request->user());
    }

    public function usage(Request $request)
    {
        return Usage::for($request->user());
    }

    public function destroy(Request $request)
    {
        $user = $request->user();
        $receipt = (string) Str::uuid();
        DB::table('account_deletions')->insert(['id' => $receipt, 'status' => 'pending', 'created_at' => now()]);
        $user->forceFill(['deletion_requested_at' => now()])->save();
        Purge::account($user);
        DB::table('account_deletions')->where('id', $receipt)->update(['status' => 'completed']);

        return response()->json(['receipt' => $receipt], 202);
    }

    public function deletionStatus(string $receipt)
    {
        $status = DB::table('account_deletions')->where('id', $receipt)->value('status') ?? ApiError::throw('not_found', 404);

        return ['status' => $status];
    }
}
