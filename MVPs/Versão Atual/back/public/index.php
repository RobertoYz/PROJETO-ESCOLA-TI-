<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Edge Microcache Fast-Path (< 1ms) para listagem pública não-paginada de editais (GET /api/editais) sem filtros dinâmicos
if (
    ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET'
    && empty($_SERVER['HTTP_AUTHORIZATION'])
    && !isset($_GET['page'])
    && !isset($_GET['per_page'])
    && empty($_GET['startup_id'])
    && empty($_GET['favoritos'])
    && empty($_GET['apenas_favoritos'])
    && empty($_GET['busca'])
    && empty($_GET['fontes'])
    && empty($_GET['perfil'])
    && empty($_GET['abrangencia'])
    && empty($_GET['match_minimo'])
    && empty($_GET['orcamento_minimo'])
    && empty($_GET['ordenacao'])
) {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    if ($uriPath === '/api/editais') {
        $fonteRaw = $_GET['fonte'] ?? null;
        $fonteLower = $fonteRaw ? strtolower((string) $fonteRaw) : 'todos';
        if ($fonteLower !== 'favoritos') {
            $snapshotFile = __DIR__ . '/../storage/framework/cache/editais_fast_snapshot.json';
            if (is_file($snapshotFile)) {
                $fonteKey = ($fonteRaw && $fonteLower !== 'todos') ? strtoupper(trim((string) $fonteRaw)) : 'ALL';
                $snapshot = json_decode((string) @file_get_contents($snapshotFile), true);
                if (isset($snapshot['entries'][$fonteKey])) {
                    $entry = $snapshot['entries'][$fonteKey];
                    $etag = $entry['etag'];
                    $ifNoneMatch = isset($_SERVER['HTTP_IF_NONE_MATCH']) ? trim($_SERVER['HTTP_IF_NONE_MATCH']) : '';

                    header('Access-Control-Allow-Origin: *');
                    header('ETag: ' . $etag);
                    header('Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600');

                    if ($ifNoneMatch === $etag) {
                        header('X-Cache-Hit: EDGE-ETAG-304');
                        http_response_code(304);
                        exit;
                    }

                    header('Content-Type: application/json; charset=UTF-8');
                    header('X-Cache-Hit: EDGE-SNAPSHOT');
                    echo $entry['json'];
                    exit;
                }
            }
        }
    }
}

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require __DIR__.'/../vendor/autoload.php';

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once __DIR__.'/../bootstrap/app.php';

$app->handleRequest(Request::capture());
