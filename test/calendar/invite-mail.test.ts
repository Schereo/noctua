import { describe, expect, it } from 'vitest'
import {
  renderInviteMail,
  type InviteMail,
  type MailEvent,
  type MailLook
} from '@main/calendar/invite-mail'
import {
  describeRepeat,
  eventForMail,
  mailChanges,
  mailWhen
} from '@main/calendar/invite-mail-model'

const event: MailEvent = {
  title: 'Planung <Q3> & "Budget"',
  when: {
    date: 'Freitag, 25. Juni 2027',
    time: '10:00 – 11:00 MESZ',
    zone: 'Zeitzone: Berlin (Europe/Berlin)'
  },
  location: 'Büro, Raum 2',
  link: 'https://meet.example.org/QuietOwlHarbour-7f3k9x2m4qv8',
  repeats: null
}
const organizer = { name: 'Lena Brandt', email: 'lena@example.com' }
const invite: InviteMail = {
  kind: 'invite',
  event,
  organizer,
  guests: ['Bob Marsh', 'carla@partner.example.net (optional)'],
  notes: 'Bitte die Zahlen mitbringen.',
  message: 'Kurz vor dem Urlaub noch einmal alle zusammen.'
}

describe('invitation mail', () => {
  it('writes subject, text and HTML for an invitation in both languages', () => {
    const de = renderInviteMail(invite, 'de')
    const en = renderInviteMail(invite, 'en')
    expect(de.subject).toBe('Einladung: Planung <Q3> & "Budget"')
    expect(en.subject).toBe('Invitation: Planung <Q3> & "Budget"')
    for (const part of [de.text, de.html]) {
      expect(part).toContain('Freitag, 25. Juni 2027')
      expect(part).toContain('10:00 – 11:00 MESZ')
      expect(part).toContain('Kurz vor dem Urlaub noch einmal alle zusammen.')
      expect(part).toContain('https://meet.example.org/QuietOwlHarbour-7f3k9x2m4qv8')
    }
    expect(de.text).toContain('Lena Brandt')
    expect(de.html).toMatch(/<html lang="de"/)
    expect(en.html).toMatch(/<html lang="en"/)
  })

  it('escapes every value from the event in the HTML', () => {
    const { html } = renderInviteMail(
      { ...invite, message: '<script>alert(1)</script>', notes: '<img src=x onerror=1>' },
      'en'
    )
    expect(html).toContain('Planung &lt;Q3&gt; &amp; &quot;Budget&quot;')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
  })

  it('links only an https video call address and loads nothing', () => {
    const safe = renderInviteMail(invite, 'en').html
    expect(safe.match(/href="/g)).toHaveLength(1)
    expect(safe).toContain('href="https://meet.example.org/QuietOwlHarbour-7f3k9x2m4qv8"')
    for (const link of ['http://meet.example.org/a', 'javascript:alert(1)', 'data:text/html,x']) {
      const html = renderInviteMail({ ...invite, event: { ...event, link } }, 'en').html
      expect(html).not.toContain('href=')
    }
    expect(safe).not.toMatch(/<img|<link|<script|src=|url\(|@import/i)
  })

  it('folds no header: the subject is one line', () => {
    const mail = renderInviteMail(
      { ...invite, event: { ...event, title: 'Eins\r\nBcc: x@example.org' } },
      'de'
    )
    expect(mail.subject).not.toMatch(/[\r\n]/)
  })

  it('names what changed in an update and whether a new answer is needed', () => {
    const moved = renderInviteMail(
      {
        ...invite,
        kind: 'update',
        changes: { when: 'Donnerstag, 24. Juni 2027, 10:00 – 11:00 MESZ' },
        needsAnswer: true
      },
      'de'
    )
    expect(moved.subject).toMatch(/^Aktualisiert/)
    expect(moved.text).toContain('Donnerstag, 24. Juni 2027, 10:00 – 11:00 MESZ')
    const details = renderInviteMail(
      { ...invite, kind: 'update', changes: { title: 'Planung', notes: true }, needsAnswer: false },
      'en'
    )
    expect(details.text).toContain('Planung')
    expect(details.text).not.toBe(moved.text)
  })

  it('writes cancellations and answers', () => {
    const cancel = renderInviteMail({ ...invite, kind: 'cancel', message: 'Leider krank.' }, 'de')
    expect(cancel.subject).toMatch(/^Termin abgesagt: /)
    expect(cancel.html).toContain('Leider krank.')
    for (const [partstat, word] of [
      ['ACCEPTED', 'Accepted'],
      ['TENTATIVE', 'Maybe'],
      ['DECLINED', 'Declined']
    ] as const) {
      const reply = renderInviteMail(
        {
          kind: 'reply',
          event,
          attendee: { name: null, email: 'bob@partner.example.net' },
          partstat,
          comment: 'Komme 5 Minuten später.'
        },
        'en'
      )
      expect(reply.subject).toContain(word)
      expect(reply.text).toContain('bob@partner.example.net')
      expect(reply.html).toContain('Komme 5 Minuten später.')
    }
  })

  it('renders the three looks from the same content', () => {
    const looks: MailLook[] = ['paper', 'quiet', 'letter']
    const html = looks.map((look) => renderInviteMail(invite, 'en', look).html)
    expect(new Set(html).size).toBe(3)
    for (const h of html) expect(h).toContain('Bob Marsh')
    expect(renderInviteMail(invite, 'en').html).toBe(html[0])
  })

  it('uses CRLF line ends in the text part', () => {
    const { text } = renderInviteMail(invite, 'en')
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })
})

const ICS = (extra = ''): string =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//test//EN',
    'BEGIN:VEVENT',
    'UID:model@noctua',
    'DTSTAMP:20270105T090000Z',
    'DTSTART:20270625T080000Z',
    'DTEND:20270625T090000Z',
    'SUMMARY:Planung',
    'ORGANIZER;CN=Lena:mailto:lena@example.com',
    'ATTENDEE;CN=Lena:mailto:lena@example.com',
    'ATTENDEE;CN=Bob Marsh:mailto:bob@partner.example.net',
    'ATTENDEE;ROLE=OPT-PARTICIPANT:mailto:carla@partner.example.net',
    extra,
    'END:VEVENT',
    'END:VCALENDAR'
  ]
    .filter(Boolean)
    .join('\r\n')

describe('event in the words of the mail', () => {
  it('formats date, time and zone in the event’s own zone', () => {
    const when = mailWhen('de', {
      startUtc: Date.UTC(2027, 5, 25, 8),
      endUtc: Date.UTC(2027, 5, 25, 9),
      allDay: false,
      tzid: 'Europe/Berlin'
    })
    expect(when).toEqual({
      date: 'Freitag, 25. Juni 2027',
      time: '10:00 – 11:00 MESZ',
      zone: 'Zeitzone: Berlin (Europe/Berlin)'
    })
    const allDay = mailWhen('en', {
      startUtc: Date.UTC(2027, 5, 25),
      endUtc: Date.UTC(2027, 5, 27),
      allDay: true,
      tzid: null
    })
    expect(allDay).toEqual({
      date: 'Friday, 25 June 2027 – Saturday, 26 June 2027',
      time: null,
      zone: null
    })
    expect(mailWhen('en', { startUtc: null, endUtc: null, allDay: false, tzid: null })).toBeNull()
  })

  it('describes the recurrences the editor can make and names others without detail', () => {
    expect(describeRepeat(null, 'en')).toBeNull()
    expect(describeRepeat('FREQ=WEEKLY;BYDAY=MO,WE', 'en')).toBe(
      'Every week on Monday and Wednesday'
    )
    expect(describeRepeat('FREQ=WEEKLY;INTERVAL=2;UNTIL=20270329T000000Z', 'de')).toBe(
      'Alle 2 Wochen, bis 29. März 2027'
    )
    expect(describeRepeat('FREQ=DAILY;COUNT=5', 'en')).toBe('Every day, 5 times')
    expect(describeRepeat('FREQ=MONTHLY;BYSETPOS=-1;BYDAY=FR', 'en')).toBe('Recurring event')
  })

  it('lists guests without the organizer and shows a video call once', () => {
    const link = 'https://meet.example.org/Room-abc'
    const model = eventForMail(
      ICS(
        [
          `CONFERENCE;VALUE=URI:${link}`,
          `LOCATION:Büro\\, Raum 2\\, ${link}`,
          `DESCRIPTION:Agenda\\n\\nVideo call: ${link}`
        ].join('\r\n')
      ),
      'en'
    )!
    expect(model.guests).toEqual(['Bob Marsh', 'carla@partner.example.net (optional)'])
    expect(model.event.link).toBe(link)
    expect(model.event.location).toBe('Büro, Raum 2')
    expect(model.notes).toBe('Agenda')
  })

  it('finds what a guest sees differently', () => {
    const before = eventForMail(ICS('LOCATION:Büro'), 'en')!
    const same = eventForMail(ICS('LOCATION:Büro'), 'en')!
    expect(mailChanges(before, same)).toEqual({})
    const after = eventForMail(
      ICS('LOCATION:Café\r\nDESCRIPTION:Neu').replace('SUMMARY:Planung', 'SUMMARY:Planung 2'),
      'en'
    )!
    expect(mailChanges(before, after)).toEqual({ title: 'Planung', location: 'Büro', notes: true })
    const moved = eventForMail(ICS('LOCATION:Büro').replace('T080000Z', 'T090000Z'), 'en')!
    expect(Object.keys(mailChanges(before, moved))).toEqual(['when'])
  })
})

describe('organizer tool mails', () => {
  const when = { date: 'Thursday, 17 December 2099', time: '14:00 – 15:00 CET', zone: null }

  it('marks a reminder in subject and banner, and keeps the answer instructions', () => {
    const en = renderInviteMail({ ...invite, variant: 'reminder' }, 'en')
    const de = renderInviteMail({ ...invite, variant: 'reminder' }, 'de')
    expect(en.subject).toBe('Reminder: Planung <Q3> & "Budget"')
    expect(de.subject).toBe('Erinnerung: Planung <Q3> & "Budget"')
    expect(de.text).toContain('Diese Einladung wartet noch auf eine Antwort.')
    expect(de.text).toContain('Zusagen, Vielleicht oder Absagen')
  })

  it('sends an event as information without asking for an answer', () => {
    const de = renderInviteMail({ ...invite, variant: 'info', guests: [] }, 'de')
    expect(de.subject).toBe('Zur Information: Planung <Q3> & "Budget"')
    expect(de.text).toContain('Eine Antwort wird nicht erwartet')
    expect(de.text).not.toContain('Zusagen, Vielleicht oder Absagen')
  })

  it('writes a proposal with the proposed and the current time', () => {
    const mail: InviteMail = {
      kind: 'proposal',
      event,
      attendee: { name: 'Jonas Weber', email: 'jonas@acme.example' },
      proposed: when,
      comment: 'Mornings are <blocked>'
    }
    const en = renderInviteMail(mail, 'en')
    const de = renderInviteMail(mail, 'de')
    expect(de.subject).toBe('Neue Zeit vorgeschlagen: Planung <Q3> & "Budget"')
    expect(de.text).toContain('Jonas Weber schlägt eine neue Zeit vor.')
    for (const part of [en.text, en.html]) {
      expect(part).toContain('Thursday, 17 December 2099')
      expect(part).toContain('Freitag, 25. Juni 2027')
    }
    expect(en.html).toContain('Mornings are &lt;blocked&gt;')
    expect(en.html).not.toContain('<blocked>')
  })

  it('tells a guest the organizer keeps the time', () => {
    const mail: InviteMail = {
      kind: 'keep',
      event,
      organizer,
      comment: 'Sorry, the afternoon does not work.'
    }
    const de = renderInviteMail(mail, 'de')
    const en = renderInviteMail(mail, 'en')
    expect(de.subject).toBe('Zeit bleibt: Planung <Q3> & "Budget"')
    expect(de.text).toContain('Lena Brandt bleibt bei der Zeit.')
    expect(en.text).toContain('Sorry, the afternoon does not work.')
    expect(en.text).toContain('Freitag, 25. Juni 2027')
  })
})
