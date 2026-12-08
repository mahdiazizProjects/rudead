package com.rudead.app.faith

import java.time.LocalDate

data class Verse(val text: String, val ref: String, val thought: String)

/**
 * Daily verses from the World English Bible (public domain, no licence needed).
 * Each text was checked against ebible.org/eng-web. Keep additions short and in WEB wording.
 */
object Verses {
    val all = listOf(
        Verse("They are new every morning. Great is your faithfulness.", "Lamentations 3:23", "Today starts with mercy, not a scorecard."),
        Verse("Yahweh is your keeper.", "Psalm 121:5", "Before anyone checks on you, you are already kept."),
        Verse("He who keeps you will not slumber.", "Psalm 121:3", "While you sleep, Someone stays awake."),
        Verse("Am I my brother’s keeper?", "Genesis 4:9", "The answer is yes. Who could use a call from you today?"),
        Verse("Two are better than one, because they have a good reward for their labor.", "Ecclesiastes 4:9", "You were not made to carry life alone."),
        Verse("Bear one another’s burdens, and so fulfill the law of Christ.", "Galatians 6:2", "Is someone carrying something heavy? A short message helps."),
        Verse("Yahweh is near to those who have a broken heart.", "Psalm 34:18", "Hard days are not hidden from him. It’s OK to say so."),
        Verse("Come to me, all you who labor and are heavily burdened, and I will give you rest.", "Matthew 11:28", "Rest is an invitation, not a reward."),
        Verse("Don’t you be afraid, for I am with you.", "Isaiah 41:10", "Alone in the room is not alone."),
        Verse("I will in no way leave you, neither will I in any way forsake you.", "Hebrews 13:5", "A promise that does not depend on how today goes."),
        Verse("God sets the lonely in families.", "Psalm 68:6", "Your circle is part of that answer. So are you, for someone else."),
        Verse("Therefore exhort one another, and build each other up, even as you also do.", "1 Thessalonians 5:11", "Send a little light to someone today."),
        Verse("And be kind to one another, tender hearted, forgiving each other, just as God also in Christ forgave you.", "Ephesians 4:32", "Is there someone you have drifted from? It is never too late to reach out."),
        Verse("You are the light of the world.", "Matthew 5:14", "Your lantern is not only for you."),
        Verse("In peace I will both lay myself down and sleep, for you alone, Yahweh, make me live in safety.", "Psalm 4:8", "Your sleep hours never count against you."),
    )

    fun forDay(date: LocalDate = LocalDate.now()): Verse = all[Math.floorMod(date.toEpochDay(), all.size.toLong()).toInt()]
}
