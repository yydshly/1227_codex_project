const $ = (selector) => document.querySelector(selector)
const grid = $('#grid')
const dialog = $('dialog')
const search = $('input')
const cards = new Map()
let selected = '全部'

function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

for (const project of projects) {
  const { number, title, cover, alt, kind, format, summary } = project
  const card = document.createElement('a')
  card.href = '#' + number
  card.className = 'card'
  card.setAttribute('aria-haspopup', 'dialog')
  const image = new Image()
  image.alt = alt
  image.loading = 'lazy'
  image.addEventListener('load', () => {
    if (image.naturalWidth / image.naturalHeight < 1.5) image.classList.add('portrait')
  })
  image.src = cover
  const frame = element('div', '')
  frame.append(image)
  card.append(frame, element('small', number + '　/　' + kind + '　·　' + format),
    element('h2', title), element('p', summary))
  grid.append(card)
  cards.set(project, card)
}

function filter() {
  const query = search.value.trim().toLowerCase()
  let count = 0
  for (const [item, card] of cards) {
    const text = [item.number, item.title, item.kind, item.format, item.summary, ...item.body]
    card.hidden = (selected !== '全部' && item.kind !== selected)
      || !text.join(' ').toLowerCase().includes(query)
    if (!card.hidden) count++
  }
  for (const button of $('nav').children) {
    button.setAttribute('aria-pressed', button.dataset.kind === selected)
  }
  $('#count').textContent = '显示 ' + count + ' 个项目'
  $('#empty').hidden = count > 0
}
for (const kind of new Set(['全部', ...projects.map(p => p.kind)])) {
  const button = element('button', kind)
  button.dataset.kind = kind
  const count = kind === '全部' ? projects.length : projects.filter(p => p.kind === kind).length
  button.append(element('sup', count))
  button.addEventListener('click', () => { selected = kind; filter() })
  $('nav').append(button)
}
search.addEventListener('input', filter)
$('#reset').addEventListener('click', () => {
  search.value = ''
  selected = '全部'
  filter()
  search.focus()
})

function read() {
  const p = projects.find(item => item.number === location.hash.slice(1))
  if (!p) {
    if (dialog.open) dialog.close()
    return
  }
  $('#title').textContent = p.title
  $('#art').href = p.cover
  $('#art img').src = p.cover
  $('#art img').alt = p.alt + '，打开原图'
  $('.reader small').textContent = [p.number, p.kind, p.format].join('　·　')
  $('#copy').replaceChildren(element('p', p.summary))
  if (p.archive) {
    const link = element('a', '打开项目档案　↗')
    link.className = 'archive'
    link.href = p.archive
    $('#copy').append(link)
  }
  for (const block of p.body) {
    $('#copy').append(block.startsWith('## ') ? element('h3', block.slice(3)) : element('p', block))
  }
  $('#related').textContent = '接着读　' + p.relatedTitle + '　→'
  $('#related').href = '#' + p.related.slice(0, 3)
  if (!dialog.open) dialog.showModal()
  $('form button').focus({ preventScroll: true })
  dialog.scrollTop = 0
}
dialog.addEventListener('close', () => {
  if (location.hash) history.replaceState(null, '', location.href.split('#')[0])
})
dialog.addEventListener('click', e => {
  if (e.target === dialog) dialog.close()
})
window.addEventListener('hashchange', read)
filter()
read()
