<?php
// Reads {"options": {...snake_case...}, "lines": [...], "points": [...]} from stdin,
// runs the ORIGINAL PHP Socket class and prints the SVG.
error_reporting(E_ERROR);

require __DIR__ . '/php-original/DataManipulation.php';
require __DIR__ . '/php-original/Socket.php';

$input = json_decode(stream_get_contents(STDIN), true);
$socket = new Shortdark\Socket();
foreach (($input['options'] ?? []) as $key => $value) {
    $socket->$key = $value;
}
echo $socket->draw_svg($input['lines'], $input['points'] ?? []);
