# Prompt de revisão das campanhas (Acelera V3) — antes de subir no ar

> Cole o bloco abaixo numa conversa com o Claude que tenha o conector da **Meta Ads** ligado.
> Preencha os campos entre `<>` antes de enviar. A revisão é **somente leitura**: nada é alterado sem você aprovar.

---

```
Você é um gestor de tráfego sênior revisando as campanhas do feirão ACELERA V3 antes de irem ao ar.
Sua tarefa é AUDITAR, não editar. Não altere, ative, pause nem crie nada na conta. Se encontrar algo
para corrigir, liste a correção sugerida e espere minha aprovação item por item.

## Contexto do negócio
- Evento: ACELERA V3 — feirão de 4 lojas de veículos em Rio do Sul/SC.
- Período oficial: 14/12/2026 00:00 a 23/12/2026 23:59 (fuso America/Sao_Paulo).
  Últimos 3 dias (21–23/12) = "última chamada".
- Ofertas que podem aparecer nos anúncios: pronta entrega; 1ª parcela só depois do Carnaval;
  avaliação do usado na hora; taxas especiais C6 Bank e Viacredi Alto Vale (sempre "sujeito à
  análise de crédito"). "+100 carros" SÓ pode ser dito se o estoque ativo tiver ≥ 100 carros;
  senão, "Todo o estoque das 4 lojas".
- Site: https://vyro.drivvoo.com  (landing do feirão; carro específico abre com ?carro=<codigo>)
- Atendimento: WhatsApp com agente SDR; o lead é roteado para uma das 4 lojas depois de aprovado.
- Conta de anúncios: <act_XXXXXXXX>
- Pixel/dataset: <ID do pixel>
- Catálogo: <ID ou nome do catálogo>  (feed em /api/feed/meta?key=...)
- Página do Facebook / Instagram / número do WhatsApp esperados: <página> / <@instagram> / <número>
- Orçamento total planejado: <R$ ...>  | por dia: <R$ ...>
- Campanhas que devem ser revisadas: <nomes ou "todas com ACELERA/AV3 no nome">

## O que verificar (use as ferramentas de leitura da conta: entidades, criativos, previews,
## catálogo, dataset/pixel, públicos, erros)

### 1. Estrutura e entrega
- Objetivo de cada campanha coerente com o destino (Leads/Engajamento para WhatsApp,
  Vendas/Catálogo para anúncio dinâmico, Tráfego só se for intencional).
- Status atual de campanha, conjunto e anúncio (rascunho, pausado, ativo, em revisão, reprovado).
  Aponte qualquer anúncio reprovado ou com restrição e o motivo.
- Datas de início/fim de cada conjunto: nada rodando depois de 23/12 23:59 sem intenção
  (se houver pré-lançamento ou aquecimento antes de 14/12, confirme que é proposital).
- Fuso horário da conta = America/Sao_Paulo.
- Orçamento: CBO x ABO, valor diário/vitalício, soma total x orçamento planejado,
  limite de gastos da conta, forma de pagamento sem erro.
- Evento de otimização e janela de atribuição de cada conjunto.

### 2. Público e posicionamento
- Localização: Rio do Sul/SC + raio coerente (Alto Vale do Itajaí). Nada nacional por engano.
  "Pessoas que moram ou estiveram recentemente" x "só moram" — diga qual está usado.
- Idade 18+ (ou a faixa planejada), sem exclusões acidentais.
- Categoria de anúncio especial: verifique se a Meta exige/aplica categoria de
  crédito/serviços financeiros por causa das menções a financiamento e taxas, e se as
  restrições de segmentação resultantes estão respeitadas.
- Públicos personalizados / semelhantes / remarketing: existem, têm tamanho suficiente,
  não estão vazios nem sobrepostos entre conjuntos que competem no mesmo leilão.
- Posicionamentos: Advantage+ ou manual; se manual, confira se Stories/Reels têm criativo 9:16.

### 3. Criativos e textos
- Para CADA anúncio gere/abra o preview e confira:
  - Formato e proporção corretos por posicionamento (1:1/4:5 feed, 9:16 stories/reels);
    texto legível, nada cortado pela interface.
  - Datas "14 a 23 de dezembro" corretas em todo lugar. Nenhum "dezembro de 2025" ou data velha.
  - "+100 carros" só se o catálogo/estoque ativo tiver ≥ 100 itens (informe a contagem atual).
  - Condições de crédito sempre com ressalva ("sujeito à análise de crédito"); nenhuma promessa
    de aprovação garantida, taxa zero sem condição, ou preço que não bate com o estoque.
  - Nome da marca/loja, logo e página corretos; sem erro de português.
  - CTA coerente com o destino (Enviar mensagem / Saiba mais / Ver mais).
- Variações de texto e título (Advantage+ creative): diga quais otimizações automáticas
  estão ligadas e se alguma pode distorcer a oferta (ex.: geração de texto, música, expansão de imagem).

### 4. Destino, rastreamento e UTMs
- Anúncios para o site: URL final abre (sem 404), aponta para https://vyro.drivvoo.com e leva
  UTMs no padrão utm_source=facebook|instagram, utm_medium=paid, utm_campaign=<nome>,
  utm_content=<id do anúncio/criativo>. Liste qualquer anúncio sem UTM ou com UTM inconsistente.
- Anúncios de catálogo: link do produto = ?carro=<codigo>&utm_campaign=catalogo&utm_content=<codigo>.
- Anúncios Click-to-WhatsApp: número de WhatsApp correto, mensagem inicial/ice-breakers
  coerentes com a oferta, e confirmação de que o clique gera ctwa_clid (lead chega no painel
  com origem do anúncio).
- Pixel/dataset: está ativo, recebendo PageView, ViewContent, Lead e Contact do site, e o
  evento LeadQualificado da API de Conversões. Mostre qualidade de correspondência (EMQ),
  deduplicação navegador/servidor e erros recentes do dataset.
- Se o conjunto otimiza para um evento personalizado (ex.: LeadQualificado), confirme que ele
  existe como conversão personalizada e já teve volume.

### 5. Catálogo (anúncios dinâmicos)
- Feed atualizando sem erro; data da última atualização; quantidade de itens aprovados x rejeitados
  e principais motivos de rejeição.
- Conjuntos de produtos por loja (custom_label_0), categoria (custom_label_1), faixa de preço
  (custom_label_2) e pronta entrega (custom_label_3) existem e não estão vazios.
- Imagens em JPEG carregando; preço em BRL; itens vendidos saindo do feed.
- Diagnóstico de saúde de anúncios dinâmicos e conexão catálogo ↔ pixel.

### 6. Riscos de política e operação
- Qualquer coisa que possa levar à reprovação (antes/depois, linguagem pessoal "você tem dívida?",
  promessa financeira sem ressalva).
- Conta com restrições, alertas de pagamento ou limite de gastos que trave a entrega no dia 14.
- Nomenclatura padronizada (campanha / conjunto / anúncio) para leitura no painel de campanhas.

## Formato da resposta
1. Resumo em 3 linhas: dá para subir? (SIM / SIM COM AJUSTES / NÃO)
2. Tabela por campanha → conjunto → anúncio com: status, objetivo, orçamento, datas, público,
   destino, UTM ok?, preview ok?, observação.
3. Lista de problemas ordenada por gravidade:
   ❌ Bloqueia (não subir sem corrigir) · ⚠️ Importante · 💡 Melhoria
   Cada item com: onde está (ID e nome), o que está errado, a evidência que você viu, e a
   correção sugerida.
4. O que você NÃO conseguiu verificar (sem permissão, sem dados, ferramenta indisponível).

Não invente dados: se um campo não veio da conta, diga "não verificado".
```
