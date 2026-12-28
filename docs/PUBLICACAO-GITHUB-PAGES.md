# Correção da publicação da Gestão — GitHub Pages

## O que foi corrigido
- Vite configurado com `base: '/gestao/'`.
- React Router configurado com `basename={import.meta.env.BASE_URL}`.
- Caminho do ícone e manifesto PWA ajustados para `/gestao/`.
- Workflow do GitHub Actions incluído para compilar o React/Vite e publicar somente a pasta `dist`.

## Como publicar
1. Envie o conteúdo desta pasta para o repositório `adegasantaines/gestao`, mantendo os caminhos e incluindo a pasta `.github`.
2. No GitHub, abra **Settings > Pages**.
3. Em **Build and deployment > Source**, selecione **GitHub Actions**.
4. Abra a aba **Actions** e aguarde o workflow `Publicar Gestão no GitHub Pages` terminar com sucesso.
5. Acesse https://adegasantaines.github.io/gestao/ e atualize com `Ctrl + F5`.

## Importante
- Não envie `src/main.tsx` como arquivo que o navegador deve executar. O navegador precisa receber os arquivos compilados da pasta `dist`.
- Não execute as migrations antigas do Supabase sem revisão. O banco atual da loja tem estrutura diferente.
- Não coloque chave `service_role` ou senha do banco em arquivos do frontend. Use somente a chave pública apropriada e políticas RLS.
- O build não foi executado neste ambiente; valide o workflow na aba Actions antes de considerar a publicação concluída.
