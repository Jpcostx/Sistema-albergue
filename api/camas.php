<?php
require __DIR__ . '/helpers.php';
exigir_login();

$pdo = conectar();
$metodo = $_SERVER['REQUEST_METHOD'];
$id = (int) ($_GET['id'] ?? 0);

if ($metodo === 'GET') {
    atualizar_status_camas($pdo);

    $where = [];
    $params = [];

    if (!empty($_GET['id_quarto'])) {
        $where[] = 'c.id_quarto = ?';
        $params[] = (int) $_GET['id_quarto'];
    }
    if (isset($_GET['tem_banheiro']) && $_GET['tem_banheiro'] !== '') {
        $where[] = 'q.tem_banheiro = ?';
        $params[] = (int) $_GET['tem_banheiro'];
    }
    if (!empty($_GET['livres_de']) && !empty($_GET['livres_ate'])) {
        $where[] = "NOT EXISTS (
            SELECT 1 FROM agendamentos a
            WHERE a.id_cama = c.id AND a.status = 'ativo'
              AND a.data_inicio < ? AND a.data_fim > ?
        )";
        $params[] = $_GET['livres_ate'];
        $params[] = $_GET['livres_de'];
    }

    $sql = "SELECT c.*, q.nome AS quarto_nome, q.capacidade AS quarto_capacidade, q.tem_banheiro
            FROM camas c
            JOIN quartos q ON q.id = c.id_quarto"
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . " ORDER BY q.nome, c.identificacao";

    $st = $pdo->prepare($sql);
    $st->execute($params);
    responder($st->fetchAll());
}

if ($metodo === 'POST' || $metodo === 'PUT') {
    $d = ler_json();
    $idQuarto = (int) ($d['id_quarto'] ?? 0);
    $identificacao = trim($d['identificacao'] ?? '');
    $tipo = $d['tipo'] ?? 'normal';
    $posicaoBeliche = ($tipo === 'beliche') ? ($d['posicao_beliche'] ?? 'superior') : null;
    $pertoPorta = !empty($d['perto_porta']) ? 1 : 0;
    $pertoJanela = !empty($d['perto_janela']) ? 1 : 0;
    $solManha = !empty($d['sol_manha']) ? 1 : 0;
    $peculiaridades = trim($d['peculiaridades'] ?? '');
    $precoDiaria = (float) ($d['preco_diaria'] ?? 0);

    if ($idQuarto <= 0 || $identificacao === '' || $precoDiaria <= 0) {
        erro('Preencha quarto, identificação e valor da diária.', 422);
    }

    // Valida limite de vagas do quarto
    $stCap = $pdo->prepare('SELECT capacidade FROM quartos WHERE id = ?');
    $stCap->execute([$idQuarto]);
    $capacidade = (int) $stCap->fetchColumn();

    $stCount = $pdo->prepare('SELECT COUNT(*) FROM camas WHERE id_quarto = ? AND id <> ?');
    $stCount->execute([$idQuarto, $id]);
    if ((int) $stCount->fetchColumn() >= $capacidade) {
        erro("Este quarto já atingiu o limite de {$capacidade} vagas.", 409);
    }

    try {
        if ($metodo === 'POST') {
            $sql = 'INSERT INTO camas (id_quarto, identificacao, tipo, posicao_beliche, perto_porta, perto_janela, sol_manha, peculiaridades, preco_diaria)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
            $pdo->prepare($sql)->execute([
                $idQuarto, $identificacao, $tipo, $posicaoBeliche,
                $pertoPorta, $pertoJanela, $solManha, $peculiaridades, $precoDiaria
            ]);
            responder(['ok' => true], 201);
        } else {
            $sql = 'UPDATE camas
                    SET id_quarto = ?, identificacao = ?, tipo = ?, posicao_beliche = ?,
                        perto_porta = ?, perto_janela = ?, sol_manha = ?, peculiaridades = ?, preco_diaria = ?
                    WHERE id = ?';
            $pdo->prepare($sql)->execute([
                $idQuarto, $identificacao, $tipo, $posicaoBeliche,
                $pertoPorta, $pertoJanela, $solManha, $peculiaridades, $precoDiaria, $id
            ]);
            responder(['ok' => true]);
        }
    } catch (PDOException $e) {
        erro('Já existe uma vaga com essa identificação neste quarto.', 409);
    }
}

if ($metodo === 'DELETE') {
    try {
        $pdo->prepare('DELETE FROM camas WHERE id = ?')->execute([$id]);
        responder(['ok' => true]);
    } catch (PDOException $e) {
        erro('Não é possível excluir: a vaga possui agendamentos.', 409);
    }
}