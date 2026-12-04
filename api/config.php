<?php
return [
    'db_host'    => getenv('ALBERGUE_DB_HOST') ?: '127.0.0.1',
    'db_port'    => getenv('ALBERGUE_DB_PORT') ?: '3306',
    'db_name'    => getenv('ALBERGUE_DB_NAME') ?: 'albergue',
    'db_user'    => getenv('ALBERGUE_DB_USER') ?: 'root',
    'db_pass'    => getenv('ALBERGUE_DB_PASS') ?: '',
    'timezone'   => 'America/Sao_Paulo',
];
