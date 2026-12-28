package com.strangertalk.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.SheetValue
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.strangertalk.app.data.ANYWHERE
import com.strangertalk.app.data.countries
import com.strangertalk.app.data.countryName
import com.strangertalk.app.data.flag

/** With [detected] set, it also offers "Anywhere" and puts that country on top. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CountryPicker(detected: String?, onPick: (String) -> Unit, onDismiss: () -> Unit) {
    var search by remember { mutableStateOf("") }
    val shown = remember(search) {
        val all = if (detected == null) countries else listOf(ANYWHERE, detected) + (countries - detected)
        all.filter { placeName(it).contains(search.trim(), ignoreCase = true) }
    }
    ModalBottomSheet(onDismiss, sheetState = rememberBottomSheetState(SheetValue.Hidden, enabledValues = setOf(SheetValue.Hidden, SheetValue.Expanded))) {
        Column(Modifier.fillMaxHeight(0.9f)) {
            OutlinedTextField(
                search, { search = it }, Modifier.fillMaxWidth().padding(horizontal = 20.dp),
                label = { Text("Search countries") }, singleLine = true, shape = RoundedCornerShape(16.dp),
            )
            LazyColumn(Modifier.padding(top = 8.dp)) {
                items(shown, key = { it }) { code ->
                    Text(
                        "${placeIcon(code)}   ${placeName(code)}",
                        Modifier.fillMaxWidth().clickable { onPick(code) }.padding(horizontal = 24.dp, vertical = 14.dp),
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
            }
        }
    }
}

fun placeName(code: String) = if (code == ANYWHERE) "Anywhere" else countryName(code)
fun placeIcon(code: String) = if (code == ANYWHERE) "🌍" else flag(code)
