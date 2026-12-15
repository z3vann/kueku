<?php
foreach (['siti123','dewi123','rina123','lilis123','fatin123'] as $p) {
    echo $p . ' => ' . password_hash($p, PASSWORD_BCRYPT) . PHP_EOL;
}
