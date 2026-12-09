function inflation(rows) {
  let total = 0;
  let weight = 0;
  for (const [index, , coveredWeight] of rows) {
    if (index === null || !coveredWeight) continue;
    total += (index - 100) * coveredWeight;
    weight += coveredWeight;
  }
  return weight ? total / weight : null;
}

const decimal = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat('ru-RU', {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero',
});
const showPercent = value => value === null ? '—' : percent.format(value / 100);

function setup({ products, detailProducts, sources, regions }) {
  const region = document.querySelector('#region');
  const basket = document.querySelector('#basket');
  const personal = document.querySelector('#personal');
  const official = document.querySelector('#official');
  const status = document.querySelector('#selection');
  const clear = document.querySelector('#clear');
  const groupedSelection = new Set();
  const detailSelection = new Set();
  const basicList = document.querySelector('#basic-list');
  const table = document.querySelector('#basket-table');
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panel = document.querySelector('#basket-panel');
  const search = document.querySelector('#search');
  const matches = document.querySelector('#matches');
  let mode;
  const normalize = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const searchable = detailProducts.map(product => normalize(`${product.name} ${product.code}`));
  const selection = () => mode === 'detail' ? detailSelection : groupedSelection;
  const currentRegion = () => byId.get(region.value);
  const currentRows = () => mode === 'detail' ? currentRegion().detailRows : currentRegion().rows;
  const byId = new Map(regions.map(item => [item.id, item]));
  for (const item of [...regions].sort((a, b) => a.name.localeCompare(b.name, 'ru'))) {
    region.add(new Option(item.name, item.id));
  }
  region.value = byId.has('73000000000') ? '73000000000' : regions[0].id;

  function updateResult() {
    const rows = currentRows();
    const selected = selection();
    const included = [...selected].map(id => rows[id]).filter(row => row[2] > 0);
    personal.value = showPercent(inflation(included));
    clear.disabled = !selected.size;
    status.textContent = selected.size
      ? `В расчёте ${included.length} из ${selected.size} выбранных позиций.`
      : 'Отметьте товары и услуги, которые покупаете.';
  }

  function makeLabel(product, id, row) {
    const selected = selection();
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = selected.has(id);
    checkbox.disabled = !(row[2] > 0) && !checkbox.checked;
    if (!(row[2] > 0)) label.title = 'Нет данных для расчёта';
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(id);
      else selected.delete(id);
      checkbox.disabled = !(row[2] > 0) && !checkbox.checked;
      updateResult();
    });
    label.append(checkbox, product.name);
    return label;
  }

  function renderRegion() {
    const current = currentRegion();
    official.textContent = showPercent(current.official === null ? null : current.official - 100);
    const rows = currentRows();
    const basic = mode === 'basic';
    const detailed = mode === 'detail';
    const terms = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
    const target = basic ? basicList : basket;
    target.replaceChildren();
    let group = '';
    let groupList;
    let count = 0;
    (detailed ? detailProducts : products).forEach((product, id) => {
      if (detailed && !terms.every(term => searchable[id].includes(term))) return;
      count += 1;
      if (basic) {
        if (group !== product.group) {
          group = product.group;
          const section = document.createElement('section');
          const title = document.createElement('h3');
          title.textContent = group;
          groupList = document.createElement('div');
          groupList.className = 'checklist';
          section.append(title, groupList);
          basicList.append(section);
        }
        groupList.append(makeLabel(product, id, rows[id]));
        return;
      }
      if (!detailed && group !== product.group) {
        group = product.group;
        const heading = basket.insertRow().insertCell();
        heading.colSpan = 3;
        heading.className = 'group';
        heading.textContent = group;
      }
      const [index, weight, covered] = rows[id];
      const row = basket.insertRow();
      const cell = row.insertCell();
      cell.append(makeLabel(product, id, rows[id]));
      if (!detailed) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Состав позиции';
        const components = document.createElement('p');
        components.textContent = product.codes.map(code => `${code} · ${sources[code]}`).join('\n');
        details.append(summary, components);
        cell.append(details);
      }
      if (!covered || covered < weight) {
        const note = document.createElement('small');
        note.textContent = !covered
          ? 'Нет данных для расчёта'
          : `Учтено ${decimal.format(covered)} из ${decimal.format(weight)}% веса`;
        cell.append(note);
      }
      row.insertCell().textContent = index === null ? '—' : decimal.format(index);
      row.insertCell().textContent = weight === null ? '—' : decimal.format(weight);
    });
    if (detailed) matches.textContent = count ? `Показано ${count} из ${detailProducts.length}` : 'По вашему запросу ничего не найдено.';
    updateResult();
  }

  function activate(tab) {
    mode = tab.id.slice(4);
    for (const button of tabs) {
      button.setAttribute('aria-selected', String(button === tab));
      button.tabIndex = button === tab ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', tab.id);
    basicList.hidden = mode !== 'basic';
    table.hidden = mode === 'basic';
    document.querySelector('#detail-tools').hidden = mode !== 'detail';
    document.querySelector('#detail-method').hidden = mode !== 'detail';
    document.querySelector('#group-method').hidden = mode !== 'medium';
    renderRegion();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', event => {
      const destinations = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!(event.key in destinations)) return;
      event.preventDefault();
      const next = tabs[destinations[event.key]];
      activate(next);
      next.focus();
    });
  });
  search.addEventListener('input', renderRegion);
  region.addEventListener('change', renderRegion);
  clear.addEventListener('click', () => {
    selection().clear();
    renderRegion();
    const list = mode === 'basic' ? basicList : basket;
    (list.querySelector('input:not(:disabled)') ?? (mode === 'detail' ? search : region)).focus();
  });
  activate(tabs.find(tab => tab.getAttribute('aria-selected') === 'true'));
  document.querySelector('#loading').hidden = true;
  document.querySelector('#calculator').hidden = false;
}

function start() {
  try {
    setup(window.inflationData);
  } catch (error) {
    console.error(error);
    document.querySelector('#loading').textContent = 'Не удалось загрузить данные. Проверьте, что data.js лежит рядом с index.html.';
  }
}

if (typeof document !== 'undefined') start();
