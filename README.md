# GoBarber App (mobile)

App mobile do GoBarber feito com Expo SDK 58 (React Native 0.88, New Architecture) e TypeScript.

## Requisitos

- Node `^22.13` ou `>=24.3`
- Yarn 1.x
- Um destes ambientes:
  - **Celular físico** com o app **Expo Go** (versão compatível com o SDK 58), ou
  - **Emulador Android** (Android Studio/AVD) com Expo Go instalado. Outra opção é usar um development build.
- API do GoBarber rodando (por padrão na porta 3333)

## Configuração da API

A URL base vem da variável `EXPO_PUBLIC_API_URL`. O valor é embutido no pacote quando ele é gerado (não dá para trocar depois de instalado) e é público: não coloque segredos nele.

### Desenvolvimento

Se a variável não estiver definida, o app usa `http://10.0.2.2:3333`, que funciona no emulador Android. `http` é aceito.

```bash
cp .env.example .env.local
# edite EXPO_PUBLIC_API_URL
```

- Emulador Android: `http://10.0.2.2:3333`
- Celular físico (Expo Go): use o IP da sua máquina na rede local, ex. `http://192.168.0.10:3333`. O celular e o PC precisam estar na mesma rede.

Reinicie o `expo start` depois de alterar a variável.

### Versão final

Fora do modo de desenvolvimento não há endereço padrão. Defina `EXPO_PUBLIC_API_URL` no ambiente que gera o pacote, com o endereço público da API, ex. `https://api.exemplo.com`.

Use `https`: iOS e Android bloqueiam `http` em versões de loja, e sem criptografia a senha e o token trafegariam abertos. O app só aceita `http` para host local (`localhost`, `127.0.0.1`, `[::1]` e `10.0.2.2`), útil em testes; o sistema ainda pode bloquear.

Se a variável faltar, for inválida ou usar `http` fora de host local, o app abre somente a tela "App sem endereço do servidor". A barra no fim da URL é ignorada.

### Recuperação de senha

"Esqueci minha senha" só pede o e-mail de recuperação. O link do e-mail abre a página da web no navegador, e é lá que a senha é trocada (o app não usa deep link). O endereço desse link vem da variável `APP_WEB_URL` da API, que precisa ser acessível pelo celular (não use `localhost`).

### Excluir conta

Em "Meu perfil", "Excluir minha conta" abre uma tela que explica o que é apagado e pede a senha. Ela usa `GET` e `POST /profile/deletion`: publique o app **depois** da API (com a API antiga, a tela avisa que a exclusão está indisponível).

### Meus agendamentos

A tela "Meus agendamentos" (aberta pela tela inicial ou pela de agendamento concluído) lista os próximos horários e permite cancelar. Ela precisa da API nova (`GET /appointments` e `PATCH /appointments/:id/cancel`): publique o app **depois** da API.

Um horário cancelado pelo cabeleireiro (na web) continua na lista até o fim do dia do agendamento, com a etiqueta "Cancelado pelo cabeleireiro" e sem o botão de cancelar. A tela inicial mostra quantos são, junto ao botão "Meus agendamentos"; tocar no aviso abre a lista. As duas telas atualizam a cada foco e quando o app volta do segundo plano. Não há notificação push. Isso usa `GET /appointments?include_canceled=true`; com uma API que ignore o parâmetro, nada muda.

## Política de Privacidade

As telas de logon, cadastro, perfil e exclusão de conta têm um link que abre `<web>/privacidade` no navegador. O texto mora só na web (rotas `/privacidade` e `/excluir-conta`); o app não tem cópia dele.

O endereço da web vem da variável `EXPO_PUBLIC_WEB_URL`, também embutida no pacote.

- Desenvolvimento: use o IP da sua máquina na rede local e a porta 3000, ex. `http://192.168.0.10:3000`. Não há endereço padrão: sem a variável, o link só mostra um aviso.
- Versão final: use `https` (`http` só em host local). Se faltar ou for inválida, o app abre normalmente e o link mostra um aviso, então confira o link antes de enviar para as lojas.

Publique a web **antes** do app. As lojas também pedem o link da política na ficha do app.

## Rodando

```bash
yarn install
npx expo start            # mostra o QR code para o Expo Go
npx expo start --android  # abre no emulador Android
```

## Scripts

| Comando          | O que faz                          |
| ---------------- | ---------------------------------- |
| `yarn start`     | Inicia o servidor de desenvolvimento |
| `yarn test`      | Testes (jest-expo + Testing Library) |
| `yarn lint`      | ESLint (`expo lint`)               |
| `yarn typecheck` | Checagem de tipos (`tsc --noEmit`) |

## Verificação automática (CI)

A cada pull request (e a cada push no `master`), o GitHub Actions roda a checagem de tipos, o lint e os testes. O resultado vermelho avisa que algo falhou, mas não bloqueia o merge.

## Estrutura

```
src/
  App.tsx           # fontes, NavigationContainer, providers
  routes/           # stacks de autenticação e do app (native-stack) + tipos
  hooks/auth.tsx    # sessão (AsyncStorage + axios)
  services/api.ts   # cliente axios
  components/       # Button, Input (react-hook-form)
  pages/            # SignIn, SignUp, ForgotPassword, Dashboard, Profile, DeleteAccount, CreateAppointment, AppointmentCreated e MyAppointments
```
