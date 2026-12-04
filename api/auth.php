<?php
require __DIR__ . '/helpers.php';

$pdo = conectar();
$acao = $_GET['acao'] ?? '';
$metodo = $_SERVER['REQUEST_METHOD'];

if ($acao === 'me') {
    exigir_login();
    responder([
        'usuario' => [
            'id' => (int) $_SESSION['usuario_id'],
            'nome' => $_SESSION['usuario_nome'],
            'login' => $_SESSION['usuario_login'],
        ]
    ]);
}

if ($acao === 'registrar' && $metodo === 'POST') {
    $d = ler_json();
    $nome = trim($d['nome'] ?? '');
    $login = trim($d['login'] ?? '');
    $senha = $d['senha'] ?? '';

    if ($nome === '' || $login === '' || strlen($senha) < 4) {
        erro('Preencha nome, login e senha (mínimo 4 caracteres).', 422);
    }

    try {
        $hash = password_hash($senha, PASSWORD_DEFAULT);
        $st = $pdo->prepare('INSERT INTO usuarios (nome, login, senha_hash) VALUES (?, ?, ?)');
        $st->execute([$nome, $login, $hash]);
        responder(['ok' => true], 201);
    } catch (PDOException $e) {
        erro('Este login já está em uso.', 409);
    }
}

if ($acao === 'login' && $metodo === 'POST') {
    iniciar_sessao();
    $d = ler_json();
    $login = trim($d['login'] ?? '');
    $senha = $d['senha'] ?? '';

    $st = $pdo->prepare('SELECT id, nome, login, senha_hash FROM usuarios WHERE login = ?');
    $st->execute([$login]);
    $u = $st->fetch();

    if (!$u || !password_verify($senha, $u['senha_hash'])) {
        erro('Login ou senha inválidos.', 401);
    }

    $_SESSION['usuario_id'] = (int) $u['id'];
    $_SESSION['usuario_nome'] = $u['nome'];
    $_SESSION['usuario_login'] = $u['login'];

    responder([
        'usuario' => [
            'id' => (int) $u['id'],
            'nome' => $u['nome'],
            'login' => $u['login'],
        ]
    ]);
}

if ($acao === 'logout' && $metodo === 'POST') {
    exigir_login();
    session_destroy();
    responder(['ok' => true]);
}

erro('Ação inválida.', 400);