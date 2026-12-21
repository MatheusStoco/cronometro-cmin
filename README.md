# Cronômetro de centiminutos

App de cronoanálise em centiminutos (1 cmin = 0,6 s) para medir operações por posto e por modelo de carro.
Os tempos ficam numa planilha do Google, por meio de um Apps Script.

- `index.html` — o app (publicado pelo GitHub Pages)
- `apps-script/` — cópia do código do Apps Script ligado à planilha (sem a chave)

O link de uso leva a chave depois do `#`: `https://matheusstoco.github.io/cronometro-cmin/#k=CHAVE`

## Atualização automática no celular
Ao publicar uma mudança no `index.html`, troque a versão em **dois lugares iguais**: a constante `APP_VER` no `index.html` e o arquivo `version.json`. Quem estiver com o app aberto (inclusive pelo atalho da tela inicial) recarrega sozinho na versão nova ao abrir ou voltar para o app. Se estiver no meio de uma medição, aparece um botão "Nova versão disponível" em vez de recarregar.

## Melhorias anotadas (para depois)
- **Medir a duração com `performance.now()`**: hoje a duração do ciclo é a diferença entre dois `Date.now()` (relógio do celular). Se o aparelho ajustar a hora no meio de um ciclo, aquele ciclo sai errado. Ideia: manter `Date.now()` para o horário de início (planilha/turno) e usar `performance.now()` para a duração; se o app for fechado no meio do ciclo, cair de volta no `Date.now()`.
