import { describe, expect, it } from 'vitest'

import { categoriesByTypeId, categoryOf } from '@/lib/dritteHalbzeit/events'

/**
 * Unit tests for the event classifier — the piece of
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) that is wrong in
 * the quietest way: a title sorted into the wrong bucket does not crash, it
 * produces a *Sünderkartei* that counts goals as fouls.
 *
 * The titles below are the ones actually observed in Kickbase's catalogue,
 * plus the variants the plan's probe recorded without seeing them scored.
 */
describe('categoryOf', () => {
  it('reads every title seen on a probed matchday', () => {
    expect(categoryOf('Possession lost')).toBe('possessionLost')
    expect(categoryOf('Forward zone pass')).toBeUndefined()
    expect(categoryOf('Pass final Third')).toBeUndefined()
    expect(categoryOf('Goal conceded')).toBe('goalConceded')
    expect(categoryOf('Tackle won')).toBe('tackleWon')
    expect(categoryOf('Foul')).toBe('foul')
    expect(categoryOf('Shot Assist')).toBe('shotAssist')
    expect(categoryOf('Corner won')).toBe('cornerWon')
    expect(categoryOf('Shot saved (GK)')).toBe('save')
    expect(categoryOf('Offside')).toBe('offside')
    expect(categoryOf('Hand Ball')).toBe('handBall')
    expect(categoryOf('Yellow Card')).toBe('yellow')
    expect(categoryOf('Mistake before Goal')).toBe('mistakeBeforeGoal')
    expect(categoryOf('Big Chance Created')).toBe('bigChanceCreated')
    expect(categoryOf('Penalty scored')).toBe('penaltyScored')
    expect(categoryOf('Big Chance missed')).toBe('bigChanceMissed')
  })

  it('reads the titles the catalogue lists but that matchday did not produce', () => {
    expect(categoryOf('Deadly Pass')).toBe('deadlyPass')
    expect(categoryOf('Penalty saved (GK)')).toBe('penaltySaved')
    expect(categoryOf('Penalty missed')).toBe('penaltyMissed')
    expect(categoryOf('Penalty conceded')).toBe('penaltyConceded')
    expect(categoryOf('Penalty won')).toBe('penaltyWon')
    expect(categoryOf('Red Card')).toBe('red')
    expect(categoryOf('2nd Yellow')).toBe('secondYellow')
    expect(categoryOf('Post')).toBe('post')
    expect(categoryOf('Own goal')).toBe('ownGoal')
    expect(categoryOf('Bonus: long range')).toBe('longRange')
    expect(categoryOf('Cleared on the Line')).toBe('clearedOnLine')
  })

  /**
   * The reason the rules are ordered rather than a lookup: five of the
   * catalogue's titles contain *goal* and only one of them is a goal.
   */
  it('does not mistake the other kinds of goal for a goal', () => {
    expect(categoryOf('Goal (Striker)')).toBe('goal')
    expect(categoryOf('Goal (Midfielder)')).toBe('goal')
    expect(categoryOf('Goal (Defender)')).toBe('goal')
    expect(categoryOf('Own goal')).not.toBe('goal')
    expect(categoryOf('Goal conceded')).not.toBe('goal')
    expect(categoryOf('Mistake before Goal')).not.toBe('goal')
  })

  /** A second booking is a yellow card by name and a sending-off in fact. */
  it('tells a second yellow from a first', () => {
    expect(categoryOf('2nd Yellow Card')).toBe('secondYellow')
    expect(categoryOf('Yellow Card')).toBe('yellow')
  })

  /** Game-mode suffixes are what made matching on ids hopeless. */
  it('ignores the per-mode suffixes', () => {
    expect(categoryOf('Foul 3 Play')).toBe('foul')
    expect(categoryOf('Possession lost PlusOne')).toBe('possessionLost')
    expect(categoryOf('Shot saved (GK) 1-ON-1')).toBe('save')
  })

  /**
   * **The catalogue is localised**, and the app asks for German — see the
   * module's own note. These are the expected German spellings; none has been
   * seen against a live `de-DE` catalogue, so this suite is what will catch a
   * wrong guess the day one is run.
   */
  it('reads the German spellings of the same actions', () => {
    expect(categoryOf('Ballverlust')).toBe('possessionLost')
    expect(categoryOf('Gegentor')).toBe('goalConceded')
    expect(categoryOf('Eigentor')).toBe('ownGoal')
    expect(categoryOf('Tor')).toBe('goal')
    expect(categoryOf('Tor (Stürmer)')).toBe('goal')
    expect(categoryOf('Torschussvorlage')).toBe('shotAssist')
    expect(categoryOf('Gelbe Karte')).toBe('yellow')
    expect(categoryOf('Gelb-Rote Karte')).toBe('secondYellow')
    expect(categoryOf('Rote Karte')).toBe('red')
    expect(categoryOf('Handspiel')).toBe('handBall')
    expect(categoryOf('Abseits')).toBe('offside')
    expect(categoryOf('Gewonnener Zweikampf')).toBe('tackleWon')
    expect(categoryOf('Ecke herausgeholt')).toBe('cornerWon')
    expect(categoryOf('Fehler vor dem Gegentor')).toBe('mistakeBeforeGoal')
    expect(categoryOf('Große Chance vergeben')).toBe('bigChanceMissed')
    expect(categoryOf('Große Chance herausgespielt')).toBe('bigChanceCreated')
    expect(categoryOf('Elfmeter verwandelt')).toBe('penaltyScored')
    expect(categoryOf('Elfmeter verschossen')).toBe('penaltyMissed')
    expect(categoryOf('Elfmeter gehalten')).toBe('penaltySaved')
    expect(categoryOf('Elfmeter verursacht')).toBe('penaltyConceded')
    expect(categoryOf('Elfmeter herausgeholt')).toBe('penaltyWon')
    expect(categoryOf('Schuss gehalten (Torwart)')).toBe('save')
    expect(categoryOf('Tödlicher Pass')).toBe('deadlyPass')
    expect(categoryOf('Bonus: Distanzschuss')).toBe('longRange')
    expect(categoryOf('Pfosten')).toBe('post')
  })

  /**
   * Five German titles contain *Tor* and only one of them is a goal — the
   * German half of the ordering problem the English rules already have.
   */
  it('does not mistake the other German compounds for a goal', () => {
    expect(categoryOf('Gegentor')).not.toBe('goal')
    expect(categoryOf('Eigentor')).not.toBe('goal')
    expect(categoryOf('Torschussvorlage')).not.toBe('goal')
    expect(categoryOf('Fehler vor dem Gegentor')).not.toBe('goal')
    expect(categoryOf('Elfmetertor')).toBe('penaltyScored')
  })

  /**
   * Five titles the **captured catalogue** has that the first pass got wrong.
   * Every one of them is a trap of the same shape: a word that means one thing
   * in isolation and the opposite inside a compound.
   */
  it('reads the traps the real catalogue contains', () => {
    // A goal *set up* is the pass before the assist — neither a goal nor one.
    expect(categoryOf('Goal Set up (Striker)')).toBe('secondAssist')
    // "Team Goal" is the club scoring, credited to the whole eleven.
    expect(categoryOf('Team Goal')).toBe('teamGoal')
    // Forcing an opponent into an own goal is a credit, not an own goal.
    expect(categoryOf('Own Goal forced')).toBe('ownGoalForced')
    expect(categoryOf('own goal')).toBe('ownGoal')
    // The woodwork is spelt three ways and only one of them is "Post".
    expect(categoryOf('Left Post')).toBe('post')
    expect(categoryOf('Right Post')).toBe('post')
    expect(categoryOf('Post "3 Play"')).toBe('post')
    // Being fouled is not committing one.
    expect(categoryOf('Fouled last third')).toBe('fouled')
    expect(categoryOf("Fouled in the opponent's half")).toBe('fouled')
    expect(categoryOf('Foul')).toBe('foul')
    expect(categoryOf('Cleared off the Line  "1-on-1"')).toBe('clearedOnLine')
  })

  /**
   * A pass that led to a shot is not an assist. It is the commonest creative
   * entry in the catalogue, and counting it as one would leave almost nobody
   * eligible for [Fleißbienchen](./insightPages.ts).
   */
  it('keeps a shot assist apart from an assist', () => {
    expect(categoryOf('Shot Assist')).toBe('shotAssist')
    expect(categoryOf('Assist')).toBe('assist')
    expect(categoryOf('Assist (Defender)')).toBe('assist')
    expect(categoryOf('Secondary Assist (Midfielder)')).toBe('secondAssist')
    // Passes to shots that went elsewhere, and a bonus paid on top of an
    // assist: none of them is a second assist.
    expect(categoryOf('Woodwork Assist')).toBeUndefined()
    expect(categoryOf('Deflected Assist')).toBeUndefined()
    expect(categoryOf('Intentional Assist')).toBeUndefined()
  })

  /**
   * **The live `de-DE` catalogue, 2026-12-15.** These are the titles the app
   * actually receives. The first block is the bug that made one matchday look
   * like a season: every one of them begins with *Tor* and is not a goal.
   */
  it('reads the German catalogue as it really is', () => {
    expect(categoryOf('Tor kassiert')).toBe('goalConceded')
    expect(categoryOf('Tor eingeleitet (MF)')).toBe('secondAssist')
    expect(categoryOf('Teamtor')).toBe('teamGoal')
    expect(categoryOf('Torschuss (aufs Tor)')).toBeUndefined()
    expect(categoryOf('Torschuss (knapp vorbei) "3 Play"')).toBeUndefined()
    expect(categoryOf('Fehler vor Torschuss')).toBeUndefined()
    expect(categoryOf('Shot on goal')).toBeUndefined()

    expect(categoryOf('Tor (MF)')).toBe('goal')
    expect(categoryOf('Tor (ANG)')).toBe('goal')
    expect(categoryOf('Tor (ABW)')).toBe('goal')
    expect(categoryOf('Tor "3 Play"')).toBe('goal')

    expect(categoryOf('Torvorlage (ABW)')).toBe('assist')
    expect(categoryOf('Absichtliche Vorlage (Bonus)')).toBeUndefined()
    expect(categoryOf('Abgefälschte Torvorlage')).toBeUndefined()
    expect(categoryOf('Aluminium-Assist')).toBeUndefined()
    expect(categoryOf('Torschussvorlage "Plus One"')).toBe('shotAssist')

    expect(categoryOf('Fehler vor Gegentor')).toBe('mistakeBeforeGoal')
    expect(categoryOf('Fernschusstor (Bonus)')).toBe('longRange')
    expect(categoryOf('Pass des Todes')).toBe('deadlyPass')
    expect(categoryOf('Großchance kreiert')).toBe('bigChanceCreated')
    expect(categoryOf('Großchance vergeben')).toBe('bigChanceMissed')
    expect(categoryOf('Großchance vereitelt (TW)')).toBeUndefined()
    expect(categoryOf('Schuss gehalten (TW)')).toBe('save')
    expect(categoryOf('Parade (TW)')).toBe('save')
    expect(categoryOf('Fernschuss gehalten (TW)')).toBe('save')
    expect(categoryOf('Lattenkracher')).toBe('post')
    expect(categoryOf('Pfostentreffer (links)')).toBe('post')
    expect(categoryOf('Gelb-Rote-Karte')).toBe('secondYellow')
    expect(categoryOf('Gefoult im letzten Drittel')).toBe('fouled')
    expect(categoryOf('Gewonnener Zweikampf')).toBe('tackleWon')
    expect(categoryOf('Luftzweikampf gewonnen')).toBeUndefined()
    expect(categoryOf('Ecke rausgeholt')).toBe('cornerWon')
    expect(categoryOf('Elfmeter rausgeholt')).toBe('penaltyWon')
    expect(categoryOf('Elfmeter verschuldet')).toBe('penaltyConceded')
    expect(categoryOf('Elfmeter gehalten (TW)')).toBe('penaltySaved')
  })

  it('leaves the structural entries alone', () => {
    expect(categoryOf('Played Minutes Bonus')).toBeUndefined()
    expect(categoryOf('Kickoff')).toBeUndefined()
    expect(categoryOf('Full time')).toBeUndefined()
  })
})

describe('categoriesByTypeId', () => {
  it('keeps only the titles it recognises', () => {
    const catalogue = new Map([
      [4249, 'Goal conceded'],
      [4270, 'Played Minutes Bonus'],
      [1000, 'Foul'],
      [1001, 'Foul 3 Play'],
    ])

    const byId = categoriesByTypeId(catalogue)

    expect(byId.get(4249)).toBe('goalConceded')
    expect(byId.get(1000)).toBe('foul')
    // The same action under a second id — the reason this is a map at all.
    expect(byId.get(1001)).toBe('foul')
    expect(byId.has(4270)).toBe(false)
  })

  it('answers empty before the catalogue has landed', () => {
    expect(categoriesByTypeId(undefined).size).toBe(0)
  })
})
