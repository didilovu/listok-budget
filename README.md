# Листок · учёт денег

Мобильное приложение для личного учёта. Данные остаются в хранилище браузера. Для переноса между устройствами или адресами сайта используйте «Данные» → «Скачать копию» и «Восстановить из файла».

## Локальный запуск

Из корня проекта выполните `python3 -m http.server 8000 --directory dist` и откройте http://localhost:8000/. Для тестов нужен Node.js 22. Запуск: `node --test`.

## Публикация на GitHub Pages

1. Убедитесь, что `didilovu/listok-budget` ещё не занят. Создайте новый **пустой публичный** репозиторий с этим именем. Используйте вход GitHub CLI через браузер или GitHub Desktop.
2. Распакуйте ZIP. Из папки с этим README выполните:

   ```sh
   git init -b main
   git add -- README.md dist test .github/workflows/pages.yml
   git commit -m "Publish Listok PWA"
   git remote add origin https://github.com/didilovu/listok-budget.git
   git push -u origin main
   ```

3. В репозитории откройте **Settings → Pages → Build and deployment → Source → GitHub Actions**. Если push запустил workflow до этой настройки, запустите его из **Actions → GitHub Pages → Run workflow**, выбрав `main`.
4. После успешного запуска откройте URL, указанный в **Settings → Pages**, в приватном окне браузера. Для данного имени ожидается https://didilovu.github.io/listok-budget/. Проверьте, что приложение открывается без входа.

Для последующих обновлений отправляйте изменения в `main`. При изменении файлов приложения обновляйте имя кэша в `dist/sw.js`, чтобы установленные экземпляры получили новую оболочку.
