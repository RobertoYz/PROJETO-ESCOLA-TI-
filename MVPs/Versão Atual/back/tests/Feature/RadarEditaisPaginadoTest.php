<?php

namespace Tests\Feature;

use App\Models\Agencia;
use App\Models\Edital;
use App\Models\EditalFavorito;
use App\Models\Plano;
use App\Models\Startup;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Radar paginado: GET /api/editais com page/per_page, filtros, busca, ordenação e favoritos no servidor,
 * formato antigo sem paginação e GET /api/editais/{id}.
 */
class RadarEditaisPaginadoTest extends TestCase
{
    use RefreshDatabase;

    private User $usuario;
    private Startup $startup;
    private User $usuarioOutraAgencia;
    private Startup $startupOutraAgencia;

    protected function setUp(): void
    {
        parent::setUp();

        $plano = Plano::create(['nome' => 'Plano Radar', 'preco' => 197.00]);

        $agencia = Agencia::create(['nome' => 'Agência Radar', 'plano_id' => $plano->id, 'status_pagamento' => 'ativo']);
        $this->usuario = User::create([
            'name' => 'Usuário Radar',
            'email' => 'radar@anjo.com.br',
            'password' => bcrypt('Senha@12345'),
            'agencia_id' => $agencia->id,
        ]);
        $this->startup = Startup::create([
            'agencia_id' => $agencia->id,
            'cnpj' => '11.222.333/0001-81',
            'razao_social' => 'Agrotech Sementes Ltda',
            'nome_fantasia' => 'Agrotech',
            'nicho_atuacao' => 'agricultura sementes',
            'estado' => 'SC',
        ]);

        $outraAgencia = Agencia::create(['nome' => 'Outra Agência', 'plano_id' => $plano->id, 'status_pagamento' => 'ativo']);
        $this->usuarioOutraAgencia = User::create([
            'name' => 'Usuário Outra',
            'email' => 'outra@anjo.com.br',
            'password' => bcrypt('Senha@12345'),
            'agencia_id' => $outraAgencia->id,
        ]);
        $this->startupOutraAgencia = Startup::create([
            'agencia_id' => $outraAgencia->id,
            'cnpj' => '22.333.444/0001-55',
            'razao_social' => 'Saude Digital Ltda',
            'nome_fantasia' => 'Saude Digital',
            'nicho_atuacao' => 'telemedicina hospitais',
            'estado' => 'SP',
        ]);
    }

    private function criarEdital(array $dados = []): Edital
    {
        return Edital::create(array_merge([
            'title' => 'Edital genérico',
            'fonte' => 'FINEP',
            'status' => 'active',
        ], $dados));
    }

    private function idsDaResposta($resposta): array
    {
        return array_column($resposta->json('data'), 'id');
    }

    /* ------------------------------ Paginação ----------------------------- */

    public function test_paginacao_padrao_tem_20_itens_e_metadados(): void
    {
        for ($i = 1; $i <= 25; $i++) {
            $this->criarEdital(['title' => "Edital {$i}"]);
        }

        $resposta = $this->actingAs($this->usuario, 'sanctum')->getJson('/api/editais?page=1');

        $resposta->assertOk()
            ->assertJsonCount(20, 'data')
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 20)
            ->assertJsonPath('meta.total', 25)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.total_catalogo', 25)
            ->assertJsonPath('meta.ordenacao', 'match_desc');

        $segunda = $this->actingAs($this->usuario, 'sanctum')->getJson('/api/editais?page=2');
        $segunda->assertOk()->assertJsonCount(5, 'data')->assertJsonPath('meta.current_page', 2);
        // Contadores do catálogo só vêm na primeira página
        $this->assertArrayNotHasKey('contagens', $segunda->json('meta'));

        // Sem repetição entre as páginas
        $this->assertCount(25, array_unique(array_merge($this->idsDaResposta($resposta), $this->idsDaResposta($segunda))));
    }

    public function test_per_page_e_limitado_a_50(): void
    {
        for ($i = 1; $i <= 60; $i++) {
            $this->criarEdital(['title' => "Edital {$i}"]);
        }

        $this->getJson('/api/editais?per_page=500')
            ->assertOk()
            ->assertJsonCount(50, 'data')
            ->assertJsonPath('meta.per_page', 50)
            ->assertJsonPath('meta.last_page', 2);

        $this->getJson('/api/editais?per_page=7&ordenacao=titulo_asc')
            ->assertOk()
            ->assertJsonCount(7, 'data');
    }

    public function test_parametros_de_paginacao_invalidos_retornam_422(): void
    {
        $this->getJson('/api/editais?page=0')->assertStatus(422);
        $this->getJson('/api/editais?per_page=abc')->assertStatus(422);
    }

    public function test_item_paginado_tem_so_os_campos_da_listagem(): void
    {
        $this->criarEdital([
            'title' => 'Edital com tudo',
            'objetivo' => str_repeat('Objetivo longo do edital. ', 40),
            'documentos' => [['titulo' => 'Contrato social', 'link' => 'https://exemplo.gov.br/a.pdf']],
            'conteudo_completo' => str_repeat('conteúdo bruto ', 500),
        ]);

        $item = $this->getJson('/api/editais?page=1')->assertOk()->json('data.0');

        $this->assertSame(
            ['id', 'name', 'org', 'budget', 'deadline', 'status', 'statusClass', 'match', 'target', 'region', 'resumo', 'favorite'],
            array_keys($item)
        );
        // Resumo limitado (o card mostra 2 linhas)
        $this->assertLessThanOrEqual(321, mb_strlen($item['resumo']));
    }

    public function test_resumo_usa_conteudo_completo_quando_nao_ha_objetivo(): void
    {
        $this->criarEdital(['title' => 'Sem objetivo', 'objetivo' => null, 'conteudo_completo' => '<p>Texto extraído do PDF</p>']);

        $item = $this->getJson('/api/editais?page=1')->json('data.0');
        $this->assertStringStartsWith('Texto extraído do PDF', $item['resumo']);

        $antigo = $this->getJson('/api/editais')->json('0');
        $this->assertSame('Texto extraído do PDF...', $antigo['objetivo']);
    }

    /* ------------------------------- Filtros ------------------------------ */

    public function test_filtro_por_fontes_aceita_lista_e_parametro_antigo(): void
    {
        $finep = $this->criarEdital(['title' => 'A FINEP', 'fonte' => 'FINEP']);
        $fapesc = $this->criarEdital(['title' => 'B FAPESC', 'fonte' => 'FAPESC']);
        $this->criarEdital(['title' => 'C FAPESP', 'fonte' => 'FAPESP']);

        $resposta = $this->getJson('/api/editais?page=1&fontes=FINEP,fapesc&ordenacao=titulo_asc');
        $this->assertSame([$finep->id, $fapesc->id], $this->idsDaResposta($resposta));
        $resposta->assertJsonPath('meta.total', 2)->assertJsonPath('meta.total_catalogo', 3);

        $this->assertSame([$fapesc->id], $this->idsDaResposta($this->getJson('/api/editais?page=1&fonte=FAPESC')));
        $this->assertCount(3, $this->getJson('/api/editais?page=1&fonte=todos')->json('data'));
    }

    public function test_contagens_por_fonte_e_favoritos_vem_do_catalogo_inteiro(): void
    {
        $a = $this->criarEdital(['fonte' => 'FINEP']);
        $this->criarEdital(['fonte' => 'FINEP']);
        $this->criarEdital(['fonte' => 'FAPESC']);
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $a->id, 'startup_id' => $this->startup->id]);

        $meta = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais?page=1&fontes=FAPESC&startup_id={$this->startup->id}")
            ->json('meta');

        $this->assertSame(2, $meta['contagens']['fontes']['FINEP']);
        $this->assertSame(1, $meta['contagens']['fontes']['FAPESC']);
        $this->assertSame(0, $meta['contagens']['fontes']['FAPDF']);
        $this->assertSame(1, $meta['contagens']['favoritos']);
        $this->assertSame(1, $meta['total']);
    }

    public function test_filtro_orcamento_minimo(): void
    {
        $this->criarEdital(['title' => 'Pequeno', 'max_budget' => 100000]);
        $grande = $this->criarEdital(['title' => 'Grande', 'max_budget' => 1500000]);
        $this->criarEdital(['title' => 'Sem valor', 'max_budget' => null]);

        $resposta = $this->getJson('/api/editais?page=1&orcamento_minimo=500000');
        $this->assertSame([$grande->id], $this->idsDaResposta($resposta));
        $this->assertSame('R$ 1.500.000,00', $resposta->json('data.0.budget'));
    }

    public function test_filtro_compatibilidade_minima(): void
    {
        $alto = $this->criarEdital(['title' => 'Alto', 'ai_match' => 90]);
        $this->criarEdital(['title' => 'Baixo', 'ai_match' => 40]);

        $resposta = $this->getJson('/api/editais?page=1&match_minimo=85');
        $this->assertSame([$alto->id], $this->idsDaResposta($resposta));
        $this->assertSame(90, $resposta->json('data.0.match'));
    }

    public function test_filtro_abrangencia(): void
    {
        $nacional = $this->criarEdital(['title' => 'Nacional sem região', 'fonte' => 'FINEP', 'regiao' => null]);
        $mg = $this->criarEdital(['title' => 'Mineiro', 'fonte' => 'FAPEMIG', 'regiao' => 'MG']);
        $go = $this->criarEdital(['title' => 'Goiano', 'fonte' => 'FAPEG', 'regiao' => 'Goiás (GO)']);
        $df = $this->criarEdital(['title' => 'Brasiliense', 'fonte' => 'FAPDF', 'regiao' => 'Distrito Federal (DF)']);

        $ids = fn (string $abrangencia) => $this->idsDaResposta(
            $this->getJson("/api/editais?page=1&ordenacao=titulo_asc&abrangencia={$abrangencia}")
        );

        $this->assertSame([$nacional->id], $ids('nacional'));
        $this->assertSame([$mg->id], $ids('mg'));
        $this->assertSame([$go->id], $ids('go'));
        $this->assertSame([$df->id, $go->id], $ids('centro-oeste'));
        $this->assertSame([$df->id, $go->id, $mg->id], $ids('estadual'));
    }

    public function test_filtro_perfil_do_beneficiario(): void
    {
        $empresa = $this->criarEdital(['title' => 'Subvenção para startup', 'publico' => 'Empresas e startups']);
        $pesquisador = $this->criarEdital(['title' => 'Bolsa de pesquisador visitante', 'publico' => 'Pesquisadores']);
        $consorcio = $this->criarEdital(['title' => 'Chamada Eureka', 'publico' => 'Consórcio de empresas', 'objetivo' => 'Cooperação internacional']);

        $ids = fn (string $perfil) => $this->idsDaResposta($this->getJson("/api/editais?page=1&ordenacao=titulo_asc&perfil={$perfil}"));

        $this->assertSame([$consorcio->id, $empresa->id], $ids('empresa_sozinha'));
        $this->assertSame([$pesquisador->id], $ids('apenas_pesquisador'));
        $this->assertSame([$consorcio->id], $ids('consorcio'));
        // Perfil desconhecido é ignorado
        $this->assertCount(3, $ids('inexistente'));
    }

    /* -------------------------------- Busca ------------------------------- */

    public function test_busca_por_texto_ignora_acentos_caixa_e_exige_todas_as_palavras(): void
    {
        $ia = $this->criarEdital(['title' => 'Inteligência Artificial na Saúde', 'objetivo' => 'Apoio a hospitais']);
        $this->criarEdital(['title' => 'Inteligência de mercado', 'objetivo' => 'Varejo']);

        $this->assertSame([$ia->id], $this->idsDaResposta($this->getJson('/api/editais?page=1&busca=INTELIGENCIA%20saude')));
        $this->assertSame([$ia->id], $this->idsDaResposta($this->getJson('/api/editais?page=1&busca=hospitais')));
        $this->assertCount(2, $this->getJson('/api/editais?page=1&busca=inteligência')->json('data'));
        $this->getJson('/api/editais?page=1&busca=blockchain')->assertJsonCount(0, 'data')->assertJsonPath('meta.total', 0);
    }

    public function test_busca_encontra_documentos_e_sinonimos_regionais(): void
    {
        $fapemig = $this->criarEdital(['title' => 'Chamada estadual', 'fonte' => 'FAPEMIG', 'regiao' => 'MG']);
        $comDoc = $this->criarEdital([
            'title' => 'Programa com anexos',
            'documentos' => [['titulo' => 'Certidão Negativa Federal', 'link' => 'https://exemplo.gov.br']],
        ]);

        $this->assertSame([$fapemig->id], $this->idsDaResposta($this->getJson('/api/editais?page=1&busca=minas%20gerais')));
        $this->assertSame([$comDoc->id], $this->idsDaResposta($this->getJson('/api/editais?page=1&busca=certidao')));
    }

    /* ------------------------------ Ordenação ----------------------------- */

    public function test_ordenacao_por_prazo_orcamento_e_titulo(): void
    {
        $semPrazo = $this->criarEdital(['title' => 'Beta', 'deadline' => null, 'max_budget' => 500]);
        $longe = $this->criarEdital(['title' => 'alfa', 'deadline' => now()->addDays(40), 'max_budget' => null]);
        $perto = $this->criarEdital(['title' => 'Gama', 'deadline' => now()->addDays(5), 'max_budget' => 9000]);
        $epoch = $this->criarEdital(['title' => 'Delta', 'deadline' => '1970-01-01 00:00:00', 'max_budget' => 100]);

        $ids = fn (string $ordem) => $this->idsDaResposta($this->getJson("/api/editais?page=1&ordenacao={$ordem}"));

        // Sem prazo e ano < 2000 ("Fluxo contínuo") vão para o fim, desempate pelo id
        $this->assertSame([$perto->id, $longe->id, $semPrazo->id, $epoch->id], $ids('prazo_asc'));
        $this->assertSame([$perto->id, $semPrazo->id, $epoch->id, $longe->id], $ids('orcamento_desc'));

        // Mesma ordem pelo caminho SQL e pelo caminho com busca (filtro em PHP)
        $this->assertSame([$perto->id, $longe->id, $semPrazo->id, $epoch->id], $this->idsDaResposta(
            $this->getJson('/api/editais?page=1&ordenacao=prazo_asc&busca=finep')
        ));
        $this->assertSame([$longe->id, $semPrazo->id, $epoch->id, $perto->id], $this->idsDaResposta(
            $this->getJson('/api/editais?page=1&ordenacao=titulo_asc&busca=finep')
        ));
    }

    public function test_ordenacao_por_compatibilidade_com_a_startup(): void
    {
        $semAfinidade = $this->criarEdital(['title' => 'Edital de energia', 'fonte' => 'FAPESP']);
        $comAfinidade = $this->criarEdital([
            'title' => 'Inovação em agricultura e sementes',
            'fonte' => 'FAPESC',
            'publico' => 'Startups',
            'max_budget' => 500000,
            'deadline' => now()->addDays(30),
        ]);

        $resposta = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais?page=1&startup_id={$this->startup->id}");

        $this->assertSame([$comAfinidade->id, $semAfinidade->id], $this->idsDaResposta($resposta));
        $matches = array_column($resposta->json('data'), 'match');
        $this->assertGreaterThan($matches[1], $matches[0]);

        // Mesmo score no formato antigo e no detalhe
        $antigo = collect($this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais?startup_id={$this->startup->id}")->json())->keyBy('id');
        $this->assertSame($matches[0], $antigo[$comAfinidade->id]['match']);

        $detalhe = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais/{$comAfinidade->id}?startup_id={$this->startup->id}");
        $this->assertSame($matches[0], $detalhe->json('match'));
    }

    public function test_ordenacao_por_compatibilidade_sem_startup_usa_score_base(): void
    {
        $baixo = $this->criarEdital(['title' => 'Baixo', 'ai_match' => 60]);
        $alto = $this->criarEdital(['title' => 'Alto', 'ai_match' => 95]);

        $this->assertSame([$alto->id, $baixo->id], $this->idsDaResposta($this->getJson('/api/editais?page=1')));
    }

    /* ------------------------------ Favoritos ----------------------------- */

    public function test_favoritos_autenticado_marca_e_filtra_pela_startup(): void
    {
        $a = $this->criarEdital(['title' => 'A']);
        $b = $this->criarEdital(['title' => 'B']);
        $c = $this->criarEdital(['title' => 'C']);
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $a->id, 'startup_id' => $this->startup->id]);
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $b->id, 'startup_id' => null]);
        // Favorito de outra startup não entra quando a startup é informada
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $c->id, 'startup_id' => $this->startupOutraAgencia->id]);

        $base = "/api/editais?page=1&ordenacao=titulo_asc&startup_id={$this->startup->id}";

        $todos = $this->actingAs($this->usuario, 'sanctum')->getJson($base)->json('data');
        $this->assertSame([true, true, false], array_column($todos, 'favorite'));

        $favoritos = $this->actingAs($this->usuario, 'sanctum')->getJson("{$base}&apenas_favoritos=1");
        $this->assertSame([$a->id, $b->id], $this->idsDaResposta($favoritos));
        $favoritos->assertJsonPath('meta.total', 2)->assertJsonPath('meta.contagens.favoritos', 2);

        // Aliases antigos continuam funcionando
        $this->assertSame([$a->id, $b->id], $this->idsDaResposta(
            $this->actingAs($this->usuario, 'sanctum')->getJson("{$base}&fonte=favoritos")
        ));
    }

    public function test_favoritos_sem_autenticacao(): void
    {
        $a = $this->criarEdital(['title' => 'A']);
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $a->id]);

        $this->getJson('/api/editais?page=1&apenas_favoritos=1')
            ->assertOk()
            ->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.total', 0)
            ->assertJsonPath('meta.contagens.favoritos', 0);

        $this->assertFalse($this->getJson('/api/editais?page=1')->json('data.0.favorite'));
        $this->getJson('/api/editais?favoritos=1')->assertOk()->assertExactJson([]);
    }

    public function test_favoritos_sao_isolados_entre_usuarios_na_listagem_paginada(): void
    {
        $a = $this->criarEdital(['title' => 'A']);
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $a->id]);

        $resposta = $this->actingAs($this->usuarioOutraAgencia, 'sanctum')->getJson('/api/editais?page=1&apenas_favoritos=1');
        $resposta->assertJsonCount(0, 'data')->assertJsonPath('meta.contagens.favoritos', 0);
    }

    /* ---------------------- Isolamento entre agências --------------------- */

    public function test_startup_de_outra_agencia_nao_e_usada_no_calculo_de_compatibilidade(): void
    {
        $edital = $this->criarEdital(['title' => 'Telemedicina para hospitais', 'publico' => 'Startups', 'fonte' => 'FAPESP']);

        $comPropria = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais?page=1&startup_id={$this->startup->id}")->json('data.0.match');

        // Tenta usar a startup de outra agência: o servidor ignora e volta para a startup da própria agência
        $comAlheia = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais?page=1&startup_id={$this->startupOutraAgencia->id}")->json('data.0.match');

        $daOutraAgencia = $this->actingAs($this->usuarioOutraAgencia, 'sanctum')
            ->getJson("/api/editais?page=1&startup_id={$this->startupOutraAgencia->id}")->json('data.0.match');

        $this->assertSame($comPropria, $comAlheia);
        $this->assertNotSame($daOutraAgencia, $comAlheia);

        $detalhe = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais/{$edital->id}?startup_id={$this->startupOutraAgencia->id}");
        $this->assertSame($comPropria, $detalhe->json('match'));
    }

    /* ------------------------- Formato antigo e detalhe ------------------- */

    public function test_sem_paginacao_mantem_formato_antigo_com_todos_os_editais(): void
    {
        for ($i = 1; $i <= 25; $i++) {
            $this->criarEdital(['title' => "Edital {$i}"]);
        }

        $resposta = $this->getJson('/api/editais');
        $resposta->assertOk()->assertJsonCount(25);

        $item = $resposta->json('0');
        foreach (['id', 'name', 'org', 'budget', 'deadline', 'status', 'statusClass', 'match', 'target', 'region',
            'objetivo', 'documentos', 'trl', 'nicho', 'faturamento', 'openDate', 'closeDate', 'resultDate', 'url',
            'favorite', 'diagnosis'] as $campo) {
            $this->assertArrayHasKey($campo, $item);
        }
        $this->assertArrayNotHasKey('data', $resposta->json());

        // Ordem antiga: por id (sem ordenacao explícita)
        $ids = array_column($resposta->json(), 'id');
        $ordenados = $ids;
        sort($ordenados);
        $this->assertSame($ordenados, $ids);
    }

    public function test_detalhe_do_edital(): void
    {
        $edital = $this->criarEdital([
            'title' => 'Edital detalhado',
            'source_url' => 'https://finep.gov.br/chamada',
            'documentos' => [['titulo' => 'Plano de trabalho', 'link' => 'https://finep.gov.br/plano.pdf']],
            'deadline' => '2027-03-10 18:00:00',
        ]);
        EditalFavorito::create(['user_id' => $this->usuario->id, 'edital_id' => $edital->id]);

        $resposta = $this->actingAs($this->usuario, 'sanctum')->getJson("/api/editais/{$edital->id}");
        $resposta->assertOk()
            ->assertJsonPath('id', $edital->id)
            ->assertJsonPath('name', 'Edital detalhado')
            ->assertJsonPath('url', 'https://finep.gov.br/chamada')
            ->assertJsonPath('deadline', '10/03/2027 às 18:00')
            ->assertJsonPath('documentos.0.titulo', 'Plano de trabalho')
            ->assertJsonPath('favorite', true);

        $this->getJson('/api/editais/999999')->assertNotFound()->assertJsonPath('message', 'Edital não encontrado.');
    }

    public function test_listagem_paginada_nao_dispara_consultas_por_item(): void
    {
        for ($i = 1; $i <= 30; $i++) {
            $this->criarEdital(['title' => "Edital {$i}"]);
        }

        $consultas = 0;
        DB::listen(function () use (&$consultas) {
            $consultas++;
        });

        $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/editais?page=1&per_page=30&startup_id={$this->startup->id}")
            ->assertOk()
            ->assertJsonCount(30, 'data');

        // Startup, favoritos, contagens (3) e a lista: o número não cresce com a quantidade de editais
        $this->assertLessThanOrEqual(8, $consultas);
    }
}
