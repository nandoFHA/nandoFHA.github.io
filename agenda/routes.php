<?php

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::prefix('agenda/{workspace}')->whereUuid('workspace')->group(function () {
    Route::get('/', function (string $workspace) {
        return DB::table('appointments')->where('workspace', $workspace)
            ->get(['patient', 'doctor', 'day', 'slot']);
    });

    Route::put('/', function (Request $request, string $workspace) {
        $today = now('America/Sao_Paulo');
        $data = $request->validate([
            'patient' => 'required|in:Ana,Bruno',
            'doctor' => 'required|in:Clara,Lucas',
            'day' => ['required', 'date_format:Y-m-d', 'after:'.$today->toDateString(),
                'before_or_equal:'.$today->copy()->addDays(5)->toDateString()],
            'slot' => 'required|in:09:00,09:30,10:00,11:30,14:00,15:30',
        ]);
        try {
            // A atualização só libera o horário anterior se o novo estiver livre.
            DB::transaction(function () use ($workspace, $data) {
                DB::table('appointments')->upsert(
                    [['workspace' => $workspace, ...$data]],
                    ['workspace', 'patient'], ['doctor', 'day', 'slot']
                );
            }, 3);
        } catch (UniqueConstraintViolationException $error) {
            return response()->json(['message' => 'Horário ocupado'], 409);
        }
        return response()->noContent();
    });

    Route::delete('/{patient}', function (string $workspace, string $patient) {
        DB::table('appointments')->where(compact('workspace', 'patient'))->delete();
        return response()->noContent();
    })->whereIn('patient', ['Ana', 'Bruno']);
});
