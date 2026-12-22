<?php
use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (in_array($path, ['/agenda.html', '/prescricao.html', '/tiss.html'], true)) {
    echo str_replace('data-mode="local"', 'data-mode="api"', file_get_contents('/site'.$path));
    return;
}
if (preg_match('~^/(rx|tiss)/[a-z0-9/-]+$~D', $path, $matches)) {
    $service = $matches[1] === 'rx' ? 'http://prescriptions:3333' : 'http://tiss:8000';
    $context = stream_context_create(['http' => [
        'method' => $_SERVER['REQUEST_METHOD'],
        'header' => "Content-Type: application/json\r\nAccept: application/json",
        'content' => file_get_contents('php://input'),
        'ignore_errors' => true, 'timeout' => 6,
    ]]);
    $body = @file_get_contents($service.$path, false, $context);
    header('Content-Type: application/json');
    http_response_code($body === false ? 502 : (int) explode(' ', $http_response_header[0])[1]);
    echo $body;
    return;
}
if (!str_starts_with($_SERVER['REQUEST_URI'], '/api/')) {
    return false;
}
require __DIR__.'/vendor/autoload.php';
Application::configure(basePath: __DIR__)
    ->withRouting(api: __DIR__.'/routes/web.php')
    ->withExceptions(function () {})
    ->withMiddleware(function () {})
    ->create()->handleRequest(Request::capture());
