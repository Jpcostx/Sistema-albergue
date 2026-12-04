<?php
$config = require __DIR__ . '/config.php';
date_default_timezone_set($config['timezone']);
header('Content-Type: application/json; charset=utf-8');

function conectar() {
    global $config;
    $dsn = "mysql:host={$config['db_host']};port={$config['db_port']};dbname={$config['db_name']};charset=utf8mb4";
    return new PDO($dsn, $config['db_user'], $config['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

function responder($dados, $codigo = 200) {
    http_response_code($codigo);
    echo json_encode($dados, JSON_UNESCAPED_UNICODE);
    exit;
}

function erro($mensagem, $codigo = 400) {
    responder(['erro' => $mensagem], $codigo);
}

function iniciar_sessao() {
    if (session_status() === PHP_SESSION_NONE) {
        session_name('albergue_sess');
        session_start();
    }
}

function exigir_login() {
    iniciar_sessao();
    if (empty($_SESSION['usuario_id'])) {
        erro('Não autenticado.', 401);
    }
}

function ler_json() {
    $dados = json_decode(file_get_contents('php://input'), true);
    return is_array($dados) ? $dados : [];
}

function calcular_dias($inicio, $fim) {
    return (int) (new DateTime($inicio))->diff(new DateTime($fim))->days;
}

function pode_cancelar($dataInicio) {
    $hoje = date('Y-m-d');
    if ($dataInicio <= $hoje) {
        return false;
    }
    return calcular_dias($hoje, $dataInicio) >= 3;
}

function cama_ocupada($pdo, $idCama, $inicio, $fim) {
    $sql = "SELECT COUNT(*) FROM agendamentos
            WHERE id_cama = ? AND status = 'ativo'
              AND data_inicio < ? AND data_fim > ?";
    $st = $pdo->prepare($sql);
    $st->execute([$idCama, $fim, $inicio]);
    return (int) $st->fetchColumn() > 0;
}

function atualizar_status_camas($pdo) {
    $hoje = date('Y-m-d');
    $sql = "UPDATE camas c
            SET c.status = IF(EXISTS (
                SELECT 1 FROM agendamentos a
                WHERE a.id_cama = c.id AND a.status = 'ativo'
                  AND a.data_inicio <= ? AND a.data_fim > ?
            ), 'alugada', 'disponivel')";
    $pdo->prepare($sql)->execute([$hoje, $hoje]);
}