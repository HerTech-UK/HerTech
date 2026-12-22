// Both versions use the same rubric. Only display numbers returned by the scorer.
((root) => {
  'use strict';
  const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
  const escape = text => String(text ?? '').replace(/[&<>"']/g, c => entities[c]);
  const points = n => Math.min(100, Math.max(0, Math.round(Number(n) || 0)));
  // Pasting text from Word and reading a textarea can change line endings.
  // Preserve line breaks between entries, which can affect the rubric.
  const normal = s => s.trim().replace(/\r\n?/g,'\n').replace(/[ \t]+$/gm,'');
  const sameText = (a,b) => normal(a) === normal(b);

  function tieReason(before,after,lang) {
    if(!after || before.total!==after.total)return '';
    const t = (en,zh) => lang==='zh'?zh:en;
    const weighted = report => report.dimensions.reduce((sum,d)=>sum+d.score*d.weight,0)/100;
    const from=weighted(before),to=weighted(after);
    const delta=after.dimensions.map(d=>{
      const old=before.dimensions.find(item=>item.id===d.id);
      return d.weight*d.score-(old?old.weight*old.score:0);
    });
    if(!delta.some(Boolean))return t(
      'The text changed, but each section scored the same. Rephrasing alone earns no points. Show what you did and how you checked the result.',
      '文字有改动，各项得分都没变。换个说法不会自动加分。试着补充自己做了什么，以及如何验证结果。');
    if(from===to)return t('Gains in some sections were offset by losses in others. Check the weighted changes below.',
      '部分项目的加分和其他项目的扣分按权重计算后刚好抵消。请对照下方各项变化。');
    const offset=delta.some(n=>n>0)&&delta.some(n=>n<0)
      ?t('Gains and losses partly offset each other. ','各项得分的升降部分抵消。'):'';
    return offset+t(`The weighted score moved from ${from} to ${to}. Both round to ${after.total}.`,
      `加权分从 ${from} 变为 ${to}，四舍五入后都是 ${after.total} 分。`);
  }

  function render({before, after, role, lang}) {
    const t = (en, zh) => lang === 'zh' ? zh : en;
    const report = after || before;
    const total = points(report.total);
    const title = after ? t('Revised CV score', '修改后评分') : t('Original CV score', '原简历评分');
    const previous = new Map(before.dimensions.map(d => [d.id, d]));
    function explainChange() {
      if (!after) return '';
      if (before.total===after.total) return `<p class="cv-report-change">${escape(tieReason(before,after,lang))}</p>`;
      const changes = after.dimensions.flatMap(d => {
        const old = previous.get(d.id);
        if (old?.score == null || d.score == null || !d.weight || d.weight !== old.weight || d.score === old.score) return [];
        return [{d, old, effect: (d.score - old.score) * d.weight / 100}];
      }).sort((a,b) => Math.abs(b.effect) - Math.abs(a.effect));
      if (!changes.length) return '';
      const {d, old, effect} = changes[0];
      const amount = (effect > 0 ? '+' : '') + effect;
      const label = changes.length > 1 ? t('Largest change', '影响最大') : t('What changed', '分数变化');
      return `<p class="cv-report-change"><b>${label}</b> · ${escape(d.label)} ${points(old.score)} → ${points(d.score)} · ${points(d.weight)}% ${t('weight','权重')} · ${t('weighted change ','加权 ')}${escape(amount)}${t('',' 分')}</p>`;
    }
    const gap = d => d.weight * (100 - d.score);
    const focus = report.dimensions.filter(d => d.weight && d.tip && d.score < 100)
      .sort((a,b) => gap(b) - gap(a))[0];

    function delta(n) {
      const trend = n > 0 ? 'up' : n < 0 ? 'down' : 'same';
      return `<span class="cv-report-delta" data-trend="${trend}"><span class="visually-hidden">${t('Change ', '变化 ')}</span>${n > 0 ? '+'+n : n || '±0'}</span>`;
    }
    function row(d) {
      const old = previous.get(d.id);
      const active = d.score != null;
      const compare = after && active && old?.score != null;
      const now = points(d.score), then = points(old?.score);
      const mark = compare && then !== now
        ? `<i style="left:${then}%"></i>` : '';
      return `<details>
        <summary>
          <span class="cv-report-label">${escape(d.label)}
            ${active ? `<small>${t('Weight', '权重')} ${points(d.weight)}%</small>` : ''}
          </span>
          <span class="cv-report-track" aria-hidden="true"${active ? '' : ' hidden'}><span style="width:${now}%"></span>${mark}</span>
          <span class="cv-report-value">
            ${compare ? `<span><span class="visually-hidden">${t('Original ', '原简历 ')}</span>${then} <span aria-hidden="true">→</span></span><span class="visually-hidden">${t('Revised ', '修改后 ')}</span>` : ''}
            ${active ? `<strong>${now}</strong>` : t('Not scored','未评分')}
            ${compare ? delta(now - then) : ''}
          </span>
        </summary>
        <div class="cv-report-info">
          ${compare && old.detail && old.detail !== d.detail ? `<p><b>${t('Original', '原简历')}</b> ${escape(old.detail)}</p>` : ''}
          <p>${compare ? `<b>${t('Revised', '修改后')}</b> ` : ''}${escape(d.detail)}</p>
          ${d.tip ? `<p><b>${t('Next step','下一步')}</b> ${escape(d.tip)}</p>` : ''}
        </div>
      </details>`;
    }
    function terms(list, heading, kind) {
      if (!list?.length) return '';
      return `<div class="cv-report-terms ${kind}"><b>${heading}</b>${list.map(word => `<span>${escape(word)}</span>`).join('')}</div>`;
    }
    return `<section class="cv-report" data-no-translate lang="${t('en-GB','zh-CN')}" dir="ltr" aria-label="${title}">
      <div class="cv-report-head">
        <div class="cv-report-total" style="--score:${total}%"><strong>${total}</strong><span>/ 100</span></div>
        <div class="cv-report-heading">
          <h2>${title}</h2>
          ${role ? `<p><bdi>${escape(role)}</bdi></p>` : ''}
          ${after ? `<div>${t('Original','原简历')} ${points(before.total)} ${delta(total - points(before.total))}</div>` : ''}
        </div>
        <div class="cv-report-focus">
          ${focus ? `<b>${t('Focus on', '优先改进')} · ${escape(focus.label)}</b><p>${escape(focus.tip)}</p>` :
          `<b>${t('Final check','投递前检查')}</b><p>${t('Check each claim and figure against your own records.', '逐项核对经历和数字，确保都能用真实材料说明。')}</p>`}
        </div>
      </div>
      <div class="cv-report-body">
        ${explainChange()}
        ${!report.hasFit ? `<p class="cv-report-general">${t('General score only. Add the role requirements from the job advert to include role fit.', '当前为通用评分，暂未计入岗位匹配度。补充招聘信息中的具体要求即可评估。')}</p>` : ''}
        ${report.dimensions.map(row).join('')}
        ${terms(report.applied, t('Shown in examples','有经历支撑'), 'found')}
        ${terms(report.matched.filter(x=>!report.applied?.includes(x)), t('Mentioned only','仅有提及'), 'listed')}
        ${terms(report.missing, t('Add only if accurate','有真实经历再补充'), 'missing')}
        <p class="cv-report-method">${t('Each section is scored out of 100 and weighted as shown. This on-device text check measures the evidence in your CV. It cannot rank you against other applicants or predict an ATS result.', '各项满分 100，按标注的权重计算总分。评分在本机完成，竞争力仅反映简历中的经历和成果，不代表市场排名或招聘系统筛选结果。')}</p>
      </div>
    </section>`;
  }

  const api = Object.freeze({render,sameText,tieReason});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HTCvScoreUI = api;
})(globalThis);
