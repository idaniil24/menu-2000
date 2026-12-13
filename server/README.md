# Синхронизация общего плана

`sync.py` — маленький сервер на стандартной библиотеке Python (без pip) и SQLite. Хранит план и отметки «куплено» по коду комнаты. Код из 12 символов — это и есть ключ доступа: у кого код, тот видит и правит план.

Что умеет и как себя бережёт:

- `GET /api/health` и `HEAD /api/health` — проверка, что сервер жив.
- Лимиты: 240 запросов в минуту и 5 новых комнат в час с одного адреса (IPv6 считается по сети /64). Адрес берётся из последнего элемента `X-Forwarded-For`, который дописывает Caddy, поэтому подделать его из браузера нельзя.
- Не больше 2000 комнат. Пустые комнаты (созданы, но ни разу не записаны) удаляются через сутки, заброшенные — через 180 дней.
- Тело запроса до 512 КБ; кривой `Content-Length`, глубоко вложенный JSON, `rev` не числом или без полей `state` и `checked` — ответ 400.
- Медленный клиент отключается через 10 секунд и не держит блокировку базы.

## Файлы

| Файл | Куда на сервере |
|---|---|
| `sync.py`, `backup.py` | `/opt/menu-sync/` |
| `menu-sync.service`, `menu-sync-backup.service`, `menu-sync-backup.timer` | `/etc/systemd/system/` |
| `Caddyfile` | `/etc/caddy/Caddyfile` |
| `20auto-upgrades` | `/etc/apt/apt.conf.d/20auto-upgrades` |

## Установка на сервер (Debian/Ubuntu)

1. `apt install caddy unattended-upgrades` (Caddy — из его официального репозитория).
2. Скопировать файлы по таблице выше.
3. `systemctl daemon-reload && systemctl enable --now menu-sync menu-sync-backup.timer` — сервис слушает `127.0.0.1:8787`, база в `/var/lib/menu-sync/rooms.db`.
4. В `Caddyfile` поставить свой домен (A-запись на IP сервера, порты 80 и 443 открыты) и `systemctl reload caddy`. Caddy сам получает сертификат Let's Encrypt, режет тела больше 512 КБ и ставит заголовки `nosniff` и HSTS.
5. Часовой пояс: `timedatectl set-timezone UTC`.
6. На сайте в `index.html` прописать `window.MENU_SYNC_URL = 'https://ваш-домен'`.

Разрешённые сайты задаются в `SYNC_ORIGINS` (по умолчанию `https://idaniil24.github.io`).

Проверка: `curl -sI https://ваш-домен/api/health` → `200`, `systemd-analyze security menu-sync` — оценка защищённости сервиса.

## Бэкап

`menu-sync-backup.timer` раз в сутки (около 03:30 UTC) делает согласованную копию базы через SQLite backup API в `/var/lib/menu-sync-backup/rooms-ГГГГММДД.db` и хранит 14 последних. Копия на том же диске: от ошибок и порчи базы спасает, от потери сервера — нет. Для полной надёжности раз в месяц забирай последнюю копию к себе:

```
scp -i ~/.ssh/menu_server root@СЕРВЕР:/var/lib/private/menu-sync-backup/rooms-*.db .
```

Восстановление (база в режиме WAL, поэтому сначала убери её служебные файлы, иначе SQLite применит к восстановленной копии старый журнал):

```
systemctl stop menu-sync
cd /var/lib/private/menu-sync
rm -f rooms.db-wal rooms.db-shm
cp /var/lib/private/menu-sync-backup/rooms-ГГГГММДД.db rooms.db.new
chown --reference=rooms.db rooms.db.new && mv rooms.db.new rooms.db
systemctl start menu-sync
```

## Обновления

`unattended-upgrades` ставит обновления безопасности каждый день (включено файлом `20auto-upgrades`). Новое ядро начинает работать только после перезагрузки: проверить, нужна ли она, — `ls /var/run/reboot-required`.

## Где работает

Сервер ihor (Debian 12, 194.36.177.214), адрес API: https://194-36-177-214.sslip.io (Caddy + Let's Encrypt). Вход по SSH только по ключу, ufw открыт на 22/80/443, fail2ban.
