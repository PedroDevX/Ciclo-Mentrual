# 🌸 Meu Ciclo

Site privado para acompanhar o ciclo menstrual, feito com HTML, CSS e JavaScript puros, sem bibliotecas e sem servidor. Funciona no celular e no computador, e os dados ficam salvos apenas no navegador de quem usa.

> ⚠️ **Aviso:** as previsões são estimativas aproximadas, calculadas a partir dos registros. **Não devem ser usadas como método contraceptivo** nem substituem orientação médica.

## Funcionalidades

- **Início:** próxima menstruação prevista com contagem de dias, fase atual, última menstruação, ciclo médio, menstruação média, variação entre ciclos, janela fértil e ovulação estimadas.
- **Calendário:** menstruação registrada, menstruação prevista, janela fértil e ovulação em cores diferentes. Navega entre meses e, ao tocar em um dia, mostra os detalhes e permite registrar ali mesmo.
- **Registro:** data de início e término, intensidade do fluxo (leve, moderado ou intenso), sintomas e observações. Tem validação dos campos, edição e exclusão.
- **Histórico:** gráfico com a duração dos ciclos e tabela com a duração de cada menstruação e de cada ciclo, comparando com a média.
- **Previsões:** recalculadas automaticamente a cada novo registro, usando a média dos últimos 6 ciclos. Enquanto há poucos dados, valem os parâmetros das configurações.
- **Configurações:** duração do ciclo, da menstruação e da fase lútea, data da última menstruação, lembrete por notificação e senha de acesso.
- **Backup:** exportação em JSON e CSV, importação (mesclando ou substituindo) e restauração do estado anterior.

## Como usar

1. Baixe os arquivos `index.html`, `style.css` e `app.js` e deixe os três na **mesma pasta**.
2. Abra o `index.html` no navegador.
3. Toque em **Registrar menstruação** para começar.

Para usar no celular, é preciso hospedar o site (veja abaixo).

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (por exemplo, `meu-ciclo`). O GitHub Pages gratuito exige repositório público, mas ele guarda só o código, nunca os dados.
2. Em **Add file → Upload files**, envie `index.html`, `style.css`, `app.js` e este `README.md`, soltos na raiz do repositório.
3. Em **Settings → Pages**, escolha **Deploy from a branch**, selecione a branch `main` e a pasta `/ (root)`, e salve.
4. Após 1 ou 2 minutos, o site fica disponível em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.
5. No celular, abra o link e use **Adicionar à tela inicial** (menu ⋮ no Chrome do Android; Compartilhar → Adicionar à Tela de Início no Safari do iPhone).

## Privacidade e armazenamento

- Os dados são salvos no **LocalStorage** do navegador. Nada é enviado para servidores.
- Cada aparelho e cada navegador tem seus próprios dados: o que é registrado em um celular **não aparece em outro**.
- Limpar os dados do navegador apaga os registros. O Safari do iPhone também pode apagar dados de sites que ficam muito tempo sem uso. **Exporte um backup de vez em quando** em Configurações.
- A **senha de acesso** é uma trava simples de tela. Ela impede o uso casual, mas **não criptografa** os dados guardados no navegador.
- As **notificações** só funcionam com o site aberto no navegador.

## Estrutura do projeto

```
index.html   estrutura da página
style.css    visual (tema vinho, vermelho e rosa)
app.js       toda a lógica
```

O `app.js` é dividido em seções comentadas: utilidades, dados e armazenamento, cálculos, interface base, telas, ações e início.

## Integração futura com banco de dados

Toda a leitura e gravação passa por poucas funções na seção "Dados e armazenamento" do `app.js`:

- `loadDB()` carrega os dados;
- `save()` grava os dados;
- `normalizeDB()` valida qualquer conjunto de dados, usado também na importação de backup.

Para usar um banco de dados, basta trocar o conteúdo dessas funções por chamadas a uma API. O restante do código não precisa mudar. Isso também permitiria que mais de um aparelho compartilhe os mesmos registros.

## Créditos

O layout e os componentes de interface (menu lateral, cartões, modais, avisos e backup) partem da base do projeto "Minhas Finanças", adaptados para este uso.
