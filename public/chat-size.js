const count = n => n < 1000 ? String(n) : Math.round(n / 1000) + 'k'

export function chatAdvice({used,limit,compacted=0,learned}, {ended,jobs,helpers,tools}, tool='claude') {
  const fill = used / limit
  const busy = !ended || jobs.size || helpers.size || tools.size
  const clear = tool==='codex' ? 'Start a new chat' : 'Clear'
  const level = busy ? (fill>=.75 ? 1 : 0) :
    Math.min(2, (fill>=.75 ? 2 : fill>=.4 ? 1 : 0) + (compacted>0 ? 1 : 0))
  const text = busy ? (level ? clear+' when this finishes' : 'Working') :
    ['Keep going',clear+' before a new task',clear+' now'][level]
  const size = count(used)+' of about '+count(limit)+(learned ? '' : ' (estimated)')
  const title = size+(compacted ? ' · already summarized '+compacted+(compacted===1 ? ' time' : ' times') : '')
  return {fill,level,text,size,title,percent:Math.round(fill*100)+'%'}
}

// Fold both a live event stream and a reconnect snapshot in transcript order.
export class ChatActivity {
  ended = false
  jobs = new Set()
  helpers = new Set()
  tools = new Map()
  ingest(e) {
    if (e.ag==null && ['prompt','think','say','tool','ask','end'].includes(e.k)) this.ended = e.k==='end'
    if (e.k==='bg') this.jobs.add(e.id)
    if (e.k==='bgdone') this.jobs.delete(e.id)
    if (e.k==='agent') this.helpers.add(e.ag)
    if (e.k==='agentdone') {
      this.helpers.delete(e.ag)
      for (const [key,owner] of this.tools) if (owner===e.ag) this.tools.delete(key)
    }
    if (e.k==='tool' || e.k==='result') {
      const key = JSON.stringify([e.ag,e.id])
      if (e.k==='tool') this.tools.set(key,e.ag)
      else this.tools.delete(key)
    }
  }
}

export function chatBlock(el, project, advice) {
  el.hidden = !advice
  if (!advice) return
  el.dataset.level = advice.level
  el.title = advice.title
  el.innerHTML = '<h2>Chat size</h2><div class="chatProject"></div><div class="chatTrack"><i></i></div>'+
    '<div class="chatSize"></div><strong></strong><div class="chatNote">Save open work to your notes first. The old chat stays available with /resume.</div>'
  el.querySelector('.chatProject').textContent = project
  el.querySelector('i').style.width = Math.min(100,advice.fill*100)+'%'
  el.querySelector('.chatSize').textContent = advice.size
  el.querySelector('strong').textContent = advice.text
}
