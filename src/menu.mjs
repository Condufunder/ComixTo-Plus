// SPDX-License-Identifier: GPL-3.0-only
// Build the 0.8 dynamic UI lazily so visiting a new series refreshes its options.
export function chapterMenu(App, keep, prefs, state) {
  const bind = (get, set) => App.createDUIBinding({ get, set })
  const section = (id, header, footer, rows) => App.createDUISection({
    id, header, footer, isHidden: false, rows: async () => keep(await rows())
  })
  const nav = (id, label, sections) => App.createDUINavigationButton({
    id, label, form: App.createDUIForm({ sections: async () => keep(await sections()) })
  })
  const toggle = (id, label) => App.createDUISwitch({
    id: 'plus_' + id, label,
    value: bind(() => prefs.flag(state, id), v => prefs.set(state, id, Boolean(v)))
  })

  function seriesNav(item) {
    const id = item.id
    return nav('plus_series_' + id, item.title || 'Series ' + id, () => [
      section('plus_picks', 'Group priority',
        'First available choice wins. Unset choices use your defaults. Refresh chapters after changes.', async () => {
          const rule = await prefs.getRule(state, id)
          const groups = Array.from(new Set([...item.groups, ...rule.picks.filter(Boolean)]))
          const options = [''].concat(groups)
          const tokens = options.map((_, i) => String(i))
          return ['First choice', 'Second choice', 'Third choice'].map((label, index) =>
            App.createDUISelect({
              id: 'plus_choice_' + index, label, options: tokens,
              allowsMultiselect: false,
              labelResolver: async token => options[Number(token)] || 'Automatic',
              value: bind(async () => {
                const saved = (await prefs.getRule(state, id)).picks[index]
                return [String(Math.max(0, options.indexOf(saved)))]
              }, async selected => {
                const chosen = options[Number(selected && selected[0])] || ''
                await prefs.editRule(state, id, rule => { rule.picks[index] = chosen })
              })
            }))
        }),
      section('plus_override', 'All translations',
        'Temporarily show every available upload for this series. Source blocklists still apply.', () => [
          App.createDUISwitch({
            id: 'plus_all', label: 'Show All Versions',
            value: bind(async () => (await prefs.getRule(state, id)).all,
              v => prefs.editRule(state, id, row => { row.all = Boolean(v) }))
          })
        ])
    ])
  }

  return keep(nav('plus_versions', 'Chapter Versions', () => [
    section('plus_defaults', 'Chapter list',
      'One Version Only keeps the best available group per language. Turn it off to compare groups. Remove Duplicate Chapters also merges repeat uploads by the same group.', () => [
        toggle('one', 'One Version Only'), toggle('dedupe', 'Remove Duplicate Chapters')
      ]),
    section('plus_volumes', 'Volume numbers',
      'Match a missing volume to a single known volume for the same chapter. Disable this if chapter numbers restart.', () => [
        toggle('bridge', 'Match Missing Volumes')
      ]),
    section('plus_per_title', 'Reading preferences',
      'Per-series choices come first. For global priorities enter group names in order, separated by >. Use Ungrouped for a blank credit. Refresh chapters after changes.', () => [
        nav('plus_series', 'Series Preferences', () => [
          section('plus_recent', 'Recent series',
            'Open a series or refresh its chapters to list its groups here. This list keeps 24 recent series on this device.', async () => {
              const recent = await prefs.getRecent(state)
              return recent.length ? recent.map(seriesNav) : [
                App.createDUILabel({ id: 'plus_empty', label: 'No series yet', value: 'Open a title first' })
              ]
            })
        ]),
        App.createDUIInputField({
          id: 'plus_order', label: 'Global Priority',
          value: bind(() => prefs.flag(state, 'order'),
            v => prefs.set(state, 'order', String(v || '')))
        })
      ]),
    section('plus_follow_section', 'When no ranked group is available',
      'Prefer the group from the last chapter loaded for this series and language. Downloads and preloads can count. Turning this off forgets those groups.', () => [
        toggle('follow', 'Follow Last Read Scanlator')
      ])
  ]))
}
