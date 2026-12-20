"""Migrate static Damvi blog pages, preserving all SEO metadata and article bodies."""
import html, re, sys
from pathlib import Path
from urllib.parse import quote
CONTACTS = '<button type="button" class="footer-callback" data-request-callback="footer" aria-haspopup="dialog">Заказать звонок</button><a href="https://t.me/nk6357" target="_blank" rel="noreferrer">Telegram</a><a href="mailto:office@damvi.ru">office@damvi.ru</a>'
def replace_address(page):
    updated, count = re.subn(r'(<address id="contacts"><p class="footer-label">Контакты</p>).*?(</address>)',
                             lambda m: m[1]+CONTACTS+m[2], page, count=1, flags=re.S)
    assert count == 1
    return updated

groups = [
    (r'банкет|вместимост|уровень шума', 'Обсудить страницу для банкетов'),
    (r'ресторан|меню|кафе|столик|еда|гардероб|гастр|кулинар|дегустац', 'Обсудить сайт для ресторана'),
    (r'экскур|гид|выстав|музе|лектор|экспозиц|аудиогид', 'Обсудить страницу для посетителей'),
    (r'отч[её]т|метрик|конверси|статистик|посещаемост|показател', 'Обсудить, как измерить результат'),
    (r'гео|нейросет|ии-поиск|цитир|видимост|сео|индекс|шаблон выдач|сниппет|поисков|поиск[ае] |стать[июя]|публик|источник', 'Обсудить видимость в поиске'),
    (r'запис|брони|расписани|слот|при[её]м.{0,8}врем|календар', 'Обсудить запись на сайте'),
    (r'заявк|б[рp]иф|квиз|форм[аеуы]|запрос на|контакт', 'Обсудить форму заявки'),
    (r'калькулятор|смет[ауые]|расч[её]т|тариф|цен[ыауе]|стоимост', 'Обсудить расчёт на сайте'),
    (r'интеграц|синхрон|перенос данных|артикул|накладн|статус|сбо[йя]', 'Обсудить автоматизацию процесса'),
    (r'прокат|самовывоз|товар|заказ|покупк|доставк|подбор|склад|ассортимент|каталог|упаков', 'Обсудить доработку каталога'),
    (r'кабинет|доступ|вход в|парол|профил|аккаунт', 'Обсудить доработку личного кабинета'),
    (r'гаранти|сервис[аноеый]|мастер|согласован|уведомлен|письм|напоминан|канал|отве[тч]', 'Обсудить работу с обращениями'),
    (r'оплат[ауые]|абонемент|сертификат|плат[ёе]ж', 'Обсудить оплату на сайте'),
    (r'сайт|страниц|интерфейс|дизайн|мобильн|меню|лендинг|адаптац', 'Обсудить доработку сайта'),
]
def migrate(page, article):
    page=replace_address(page)
    if not article: return page
    assert 'class="article-telegram' not in page
    title=html.unescape(re.search(r'<h1[^>]*id="article-title"[^>]*>(.*?)</h1>',page,re.S)[1])
    title=re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', title)).strip()
    match=re.search(r'<aside class="article-cta .*?<a class="button button-red primary" href="[^"]+">(.*?)</a>',page,re.S)
    label=html.unescape(match[1]) if match else next((label for pattern,label in groups if re.search(pattern,title,re.I)), 'Обсудить решение для вашего бизнеса')
    draft=f'Здравствуйте! Прочитал(а) статью «{title}». Хочу обсудить похожую задачу для своего бизнеса.'
    href='https://t.me/nk6357?text='+quote(draft,safe='')
    anchor=f'<a class="button button-red" data-blog-telegram href="{href}" target="_blank" rel="noopener noreferrer">{html.escape(label)} в Telegram</a>'
    insert='<div class="article-telegram">'+anchor+'</div>'
    marker='<nav class="related-services"'
    assert page.count(marker)==1
    return page.replace(marker, insert+marker,1)

if __name__ == '__main__':
    root=Path(sys.argv[1])
    for p in root.rglob('index.html'):
        bits=p.relative_to(root).parts
        p.write_text(migrate(p.read_text(),len(bits)==2))
