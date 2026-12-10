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
  const regionSearch = document.querySelector('#region-search');
  const regionStatus = document.querySelector('#region-status');
  const custom = document.querySelector('#custom-weights');
  const expenseList = document.querySelector('#expense-list');
  const basket = document.querySelector('#basket');
  const comparisons = [
    { key: 'monthly', name: 'За месяц', personal: document.querySelector('#personal-month'), official: document.querySelector('#official-month') },
    { key: 'annual', name: 'За год', personal: document.querySelector('#personal'), official: document.querySelector('#official') },
  ];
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
  let regionId = regions.some(item => item.id === '73000000000') ? '73000000000' : regions[0].id;
  const currentRegion = () => byId.get(regionId);
  const currentRows = key => currentRegion().periods[key][mode === 'detail' ? 'detailRows' : 'rows'];
  const byId = new Map(regions.map(item => [item.id, item]));
  const sortedRegions = [...regions].sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  function filterRegions() {
    const terms = normalize(regionSearch.value.trim()).split(/\s+/).filter(Boolean);
    const found = sortedRegions.filter(item => terms.every(term => normalize(item.name).includes(term)));
    region.replaceChildren(...found.map(item => new Option(item.name, item.id)));
    region.disabled = !found.length;
    if (!found.some(item => item.id === regionId)) {
      const placeholder = new Option(found.length ? 'Выберите регион' : 'Ничего не найдено', '');
      placeholder.disabled = true;
      region.prepend(placeholder);
      region.value = '';
      regionStatus.textContent = `Сейчас выбран регион «${byId.get(regionId).name}».`;
    } else {
      region.value = regionId;
      regionStatus.textContent = '';
    }
  }
  filterRegions();

  let expenseGroup;
  const expenses = products.map((product, id) => {
    if (id === 0 || product.group !== products[id - 1].group) {
      expenseGroup = document.createElement('fieldset');
      expenseGroup.className = 'expenses';
      const heading = document.createElement('legend');
      heading.textContent = product.group;
      expenseGroup.append(heading);
      expenseList.append(expenseGroup);
    }
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.step = 'any';
    input.inputMode = 'decimal';
    input.placeholder = '₽';
    label.append(product.name, input);
    expenseGroup.append(label);
    return input;
  });

  function calculateComparisons(entries, makeRow) {
    return comparisons.map(({ key, name, personal }) => {
      const rows = currentRows(key);
      const included = entries.map(entry => makeRow(rows, entry))
        .filter(([index, , weight]) => index !== null && weight > 0);
      personal.value = showPercent(inflation(included));
      return `${name}: ${included.length} из ${entries.length} позиций.`;
    }).join(' ');
  }

  function updateResult() {
    if (mode === 'custom') {
      const invalid = expenses.some(input => !input.validity.valid);
      const entries = invalid ? [] : expenses.map((input, id) => [id, input.valueAsNumber])
        .filter(([, value]) => value > 0);
      const coverage = calculateComparisons(entries, (rows, [id, value]) => [rows[id][0], null, value]);
      status.textContent = invalid ? 'Введите неотрицательные суммы расходов.'
        : entries.length ? coverage : 'Введите расходы хотя бы по одной позиции.';
      clear.disabled = expenses.every(input => !input.value && input.validity.valid);
      return;
    }
    const selected = selection();
    const coverage = calculateComparisons([...selected], (rows, id) => rows[id]);
    clear.disabled = !selected.size;
    status.textContent = selected.size
      ? coverage
      : 'Отметьте товары и услуги, которые покупаете.';
  }

  function makeLabel(product, id, available) {
    const selected = selection();
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = selected.has(id);
    checkbox.disabled = !available && !checkbox.checked;
    if (!available) label.title = 'Нет данных для расчёта';
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(id);
      else selected.delete(id);
      checkbox.disabled = !available && !checkbox.checked;
      updateResult();
    });
    label.append(checkbox, product.name);
    return label;
  }

  function renderRegion() {
    const current = currentRegion();
    for (const { key, official } of comparisons) {
      const index = current.periods[key].official;
      official.textContent = showPercent(index === null ? null : index - 100);
    }
    if (mode === 'custom') {
      updateResult();
      return;
    }
    const monthly = currentRows('monthly');
    const annual = currentRows('annual');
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
      const [monthIndex, weight, monthCovered] = monthly[id];
      const [yearIndex, , yearCovered] = annual[id];
      const available = monthCovered > 0 || yearCovered > 0;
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
        groupList.append(makeLabel(product, id, available));
        return;
      }
      if (!detailed && group !== product.group) {
        group = product.group;
        const heading = basket.insertRow().insertCell();
        heading.colSpan = 4;
        heading.className = 'group';
        heading.textContent = group;
      }
      const row = basket.insertRow();
      const cell = row.insertCell();
      cell.append(makeLabel(product, id, available));
      if (!detailed) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Состав позиции';
        const components = document.createElement('p');
        components.textContent = product.codes.map(code => `${code} · ${sources[code]}`).join('\n');
        details.append(summary, components);
        cell.append(details);
      }
      if (!available || (monthCovered ?? 0) < weight || (yearCovered ?? 0) < weight) {
        const note = document.createElement('small');
        note.textContent = !available
          ? 'Нет данных для расчёта'
          : `Учтённый вес: за месяц ${decimal.format(monthCovered ?? 0)}%, за год ${decimal.format(yearCovered ?? 0)}%`;
        cell.append(note);
      }
      row.insertCell().textContent = monthIndex === null ? '—' : decimal.format(monthIndex);
      row.insertCell().textContent = yearIndex === null ? '—' : decimal.format(yearIndex);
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
    table.hidden = mode === 'basic' || mode === 'custom';
    custom.hidden = mode !== 'custom';
    document.querySelector('#basket-title').textContent = mode === 'custom' ? 'Ваши расходы' : 'Ваша корзина';
    clear.textContent = mode === 'custom' ? 'Очистить расходы' : 'Очистить выбор';
    document.querySelector('#basket-method').hidden = mode === 'custom';
    document.querySelector('#custom-method').hidden = mode !== 'custom';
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
  custom.addEventListener('input', updateResult);
  regionSearch.addEventListener('input', filterRegions);
  regionSearch.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || region.disabled) return;
    const options = [...region.options].filter(option => !option.disabled);
    if (options.length === 1) {
      regionId = options[0].value;
      filterRegions();
      renderRegion();
    }
    region.focus();
  });
  region.addEventListener('change', () => {
    regionId = region.value;
    filterRegions();
    renderRegion();
  });
  clear.addEventListener('click', () => {
    if (mode === 'custom') {
      for (const input of expenses) input.value = '';
      updateResult();
      expenses[0].focus();
      return;
    }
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
