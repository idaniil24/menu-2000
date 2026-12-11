# Синхронизация общего плана

`sync.py` — маленький сервер на стандартной библиотеке Python (без pip) и SQLite. Хранит план и отметки «куплено» по коду комнаты. Код из 12 символов — это и есть ключ доступа: у кого код, тот видит и правит план.

## Установка на сервер (Debian/Ubuntu)

1. Скопировать `sync.py` в `/opt/menu-sync/sync.py`, `menu-sync.service` в `/etc/systemd/system/`.
2. `systemctl daemon-reload && systemctl enable --now menu-sync` — слушает `127.0.0.1:8787`, база в `/var/lib/menu-sync/rooms.db`.
3. HTTPS через Caddy (сам получает сертификат Let's Encrypt), в `/etc/caddy/Caddyfile`:

   ```
   menu.example.ru {
       reverse_proxy 127.0.0.1:8787
   }
   ```

   Домен должен смотреть A-записью на IP сервера, порты 80 и 443 открыты.
4. На сайте в `index.html` прописать `window.MENU_SYNC_URL = 'https://menu.example.ru'`.

Разрешённые сайты задаются в `SYNC_ORIGINS` (по умолчанию `https://idaniil24.github.io`).

## Где работает

Сервер ihor (Debian 12, 194.36.177.214), адрес API: https://194-36-177-214.sslip.io (Caddy + Let's Encrypt). Вход по SSH только по ключу, ufw открыт на 22/80/443, fail2ban, автообновления безопасности.

## Бэкап

Вся база — один файл `/var/lib/menu-sync/rooms.db`.
