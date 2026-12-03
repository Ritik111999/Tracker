<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email:rfc', 'max:191', 'unique:users,email'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()->min(8)],
            'mobile' => ['nullable', 'string', 'max:30'],
            'preferred_currency' => ['nullable', 'string', 'size:3'],
            'timezone' => ['nullable', 'string', 'timezone:all'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $currency = strtoupper($data['preferred_currency'] ?? config('goasplit.defaults.currency', 'INR'));
        if (! in_array($currency, config('goasplit.supported_currencies'), true)) {
            throw ValidationException::withMessages(['preferred_currency' => 'This currency is not supported.']);
        }

        $user = User::create([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'password' => $data['password'],
            'mobile' => $data['mobile'] ?? null,
            'preferred_currency' => $currency,
            'timezone' => $data['timezone'] ?? config('goasplit.defaults.timezone', 'Asia/Kolkata'),
            'last_login_at' => now(),
        ]);

        $token = $user->createToken($data['device_name'] ?? 'mobile')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => new UserResource($user),
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $user = User::where('email', strtolower(trim($data['email'])))->first();
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => 'The email or password is incorrect.',
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken($data['device_name'] ?? 'mobile')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => new UserResource($user),
        ]);
    }

    public function me(Request $request): UserResource
    {
        return new UserResource($request->user());
    }

    public function updateProfile(Request $request): UserResource
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'mobile' => ['sometimes', 'nullable', 'string', 'max:30'],
            'upi_id' => ['sometimes', 'nullable', 'string', 'max:120', 'regex:/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/'],
            'preferred_currency' => ['sometimes', 'string', 'size:3'],
            'timezone' => ['sometimes', 'string', 'timezone:all'],
            'theme' => ['sometimes', Rule::in(['system', 'light', 'dark'])],
            'notification_preferences' => ['sometimes', 'array'],
            'notification_preferences.*' => ['boolean'],
            'avatar' => ['sometimes', 'image', 'mimes:jpg,jpeg,png,webp', 'max:'.(config('goasplit.uploads.max_avatar_mb', 4) * 1024)],
        ]);

        if (isset($data['preferred_currency'])) {
            $data['preferred_currency'] = strtoupper($data['preferred_currency']);
            if (! in_array($data['preferred_currency'], config('goasplit.supported_currencies'), true)) {
                throw ValidationException::withMessages(['preferred_currency' => 'This currency is not supported.']);
            }
        }

        $publicDisk = (string) config('filesystems.public_disk', 'public');
        if ($request->hasFile('avatar')) {
            if ($user->avatar_path) {
                Storage::disk($publicDisk)->delete($user->avatar_path);
            }
            $data['avatar_path'] = $request->file('avatar')->store('avatars/'.$user->id, [
                'disk' => $publicDisk,
                'visibility' => 'public',
            ]);
        }
        unset($data['avatar']);

        if (isset($data['notification_preferences'])) {
            $allowed = array_keys($user->notificationPreferences());
            $submitted = collect($data['notification_preferences'])
                ->only($allowed)
                ->map(fn ($value) => (bool) $value)
                ->all();
            $data['notification_preferences'] = array_merge($user->notificationPreferences(), $submitted);
        }

        $user->update($data);

        return new UserResource($user->fresh());
    }

    public function changePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()->min(8)],
        ]);

        $user = $request->user();
        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'The current password is incorrect.']);
        }

        $user->forceFill(['password' => $data['password']])->save();

        $current = $user->currentAccessToken();
        if ($current) {
            $user->tokens()->where('id', '!=', $current->id)->delete();
        }

        return response()->json(['message' => 'Password updated. Other devices were signed out.']);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);

        Password::sendResetLink(['email' => strtolower(trim($data['email']))]);

        return response()->json([
            'message' => 'If an account exists for that email, a reset link has been sent.',
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()->min(8)],
        ]);

        $status = Password::reset(
            $data,
            function (User $user, string $password) {
                $user->forceFill(['password' => $password])->save();
                $user->tokens()->delete();
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => __($status),
            ]);
        }

        return response()->json(['message' => 'Password reset. Sign in with your new password.']);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['message' => 'Signed out.']);
    }

    public function logoutAll(Request $request): JsonResponse
    {
        $request->user()->tokens()->delete();

        return response()->json(['message' => 'Signed out on all devices.']);
    }
}
