<?php
// Local preview only: php -S localhost:4173 router.php
// Serves files as they are, /<name> from <name>.html (as hosts like Netlify and Cloudflare Pages do),
// and 404.html for anything else, so pages added in the website editor work at their clean address.
$path = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (strpos($path, '..') !== false) { http_response_code(400); return true; }
$file = __DIR__ . $path;
if ($path === '/' || is_file($file) || is_dir($file)) return false;
$page = __DIR__ . rtrim($path, '/') . '.html';
if (is_file($page)) { header('Content-Type: text/html; charset=utf-8'); readfile($page); return true; }
http_response_code(404);
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__ . '/404.html');
return true;
