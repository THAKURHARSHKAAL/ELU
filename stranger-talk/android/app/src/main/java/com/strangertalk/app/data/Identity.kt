package com.strangertalk.app.data

import android.content.Context
import android.telephony.TelephonyManager
import java.util.Locale

private val adjectives = listOf(
    "Quiet", "Sleepy", "Brave", "Lucky", "Velvet", "Cosmic", "Gentle", "Midnight", "Electric", "Wandering",
    "Golden", "Curious", "Paper", "Silver", "Dizzy", "Humble", "Neon", "Salty", "Misty", "Jolly",
    "Rusty", "Secret", "Lunar", "Breezy", "Clever", "Amber", "Frosty", "Mellow", "Wild", "Tiny",
)
private val nouns = listOf(
    "Otter", "Comet", "Mango", "Lantern", "Panda", "Falcon", "Teapot", "Cactus", "Biscuit", "Robin",
    "Pebble", "Tiger", "Kite", "Noodle", "Walrus", "Violin", "Maple", "Rocket", "Badger", "Puffin",
    "Gecko", "Harbor", "Moth", "Pickle", "Raven", "Sparrow", "Turnip", "Willow", "Yak", "Zebra",
)

fun randomName() = "${adjectives.random()} ${nouns.random()}"

val emojis = listOf(
    "🦊", "🐼", "🦉", "🐙", "🐯", "🐸", "🦁", "🐨", "🐵", "🐧", "🦄", "🐝",
    "🐢", "🦋", "🐳", "🦖", "🌵", "🍄", "🌻", "🍉", "🥑", "🍩", "🎧", "🎲",
    "🚀", "🌙", "⭐", "🔥", "👻", "🤖", "👽", "🎈",
)

/** Country code from the phone network or SIM, so no location permission is needed. */
fun detectCountry(context: Context): String {
    val phone = context.getSystemService(TelephonyManager::class.java)
    return listOf(phone?.networkCountryIso, phone?.simCountryIso, Locale.getDefault().country)
        .firstNotNullOfOrNull { code -> code?.uppercase(Locale.ROOT)?.takeIf { it in countryCodes } } ?: "IN"
}

private val countryCodes = Locale.getISOCountries().toSet()

val countries: List<String> by lazy { countryCodes.sortedBy(::countryName) }

fun countryName(code: String): String = Locale.Builder().setRegion(code).build().displayCountry

fun flag(code: String): String =
    code.map { String(Character.toChars(0x1F1E6 + (it - 'A'))) }.joinToString("")
