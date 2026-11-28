(() => {
  function failed() {
    const element = document.getElementById('boot-msg')
    if (!element) return
    element.textContent = 'ゲームを読み込めませんでした。ファイルプレビューの場合は、Safari または Chrome で HTTPS の公開ページを開いてください。'
    const reload = document.getElementById('boot-reload')
    if (reload) reload.hidden = false
  }
  const reload = document.getElementById('boot-reload')
  reload?.addEventListener('click', () => location.reload())
  window.addEventListener('error', event => {
    if (event instanceof ErrorEvent || (event.target instanceof HTMLScriptElement && event.target.type === 'module')) failed()
  }, true)
  window.setTimeout(failed, 12_000)
})()
