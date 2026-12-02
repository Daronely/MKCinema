package com.mkcinema.app;

import java.util.Locale;

/** Flags for the Audio and Subtitles lists (3.9, same rules as the web player): a flag only comes from the track's own
    language tag or its name, a track nobody named gets a globe. Lists are sorted with your language first, then A to Z,
    the file's own order kept inside a language. Flags are emoji here: Android TV and Fire TV draw them. */
final class Flags {
    private Flags() { }
    /* iso 639-1, other codes, country of the flag ("" = globe), English name for sorting */
    private static final String[][] LANGS = {
        { "en", "eng", "us", "English" },
        { "es", "spa esp", "es", "Spanish" },
        { "fr", "fre fra", "fr", "French" },
        { "de", "ger deu", "de", "German" },
        { "it", "ita", "it", "Italian" },
        { "pt", "por", "pt", "Portuguese" },
        { "ru", "rus", "ru", "Russian" },
        { "ja", "jpn jap", "jp", "Japanese" },
        { "ko", "kor", "kr", "Korean" },
        { "zh", "chi zho cmn chn", "cn", "Chinese" },
        { "ar", "ara", "sa", "Arabic" },
        { "hi", "hin", "in", "Hindi" },
        { "nl", "dut nld", "nl", "Dutch" },
        { "pl", "pol", "pl", "Polish" },
        { "tr", "tur", "tr", "Turkish" },
        { "sv", "swe", "se", "Swedish" },
        { "no", "nor nob nno nb nn", "no", "Norwegian" },
        { "da", "dan", "dk", "Danish" },
        { "fi", "fin", "fi", "Finnish" },
        { "el", "gre ell", "gr", "Greek" },
        { "he", "heb", "il", "Hebrew" },
        { "cs", "cze ces", "cz", "Czech" },
        { "hu", "hun", "hu", "Hungarian" },
        { "ro", "rum ron", "ro", "Romanian" },
        { "vi", "vie", "vn", "Vietnamese" },
        { "th", "tha", "th", "Thai" },
        { "id", "ind", "id", "Indonesian" },
        { "ms", "may msa zsm", "my", "Malay" },
        { "uk", "ukr", "ua", "Ukrainian" },
        { "bg", "bul", "bg", "Bulgarian" },
        { "hr", "hrv", "hr", "Croatian" },
        { "sr", "srp scc", "rs", "Serbian" },
        { "bs", "bos", "ba", "Bosnian" },
        { "sk", "slo slk", "sk", "Slovak" },
        { "sl", "slv", "si", "Slovenian" },
        { "et", "est", "ee", "Estonian" },
        { "lv", "lav", "lv", "Latvian" },
        { "lt", "lit", "lt", "Lithuanian" },
        { "is", "ice isl", "is", "Icelandic" },
        { "ga", "gle", "ie", "Irish" },
        { "cy", "wel cym", "gb", "Welsh" },
        { "gd", "gla", "gb", "Scottish Gaelic" },
        { "ca", "cat", "ad", "Catalan" },
        { "eu", "baq eus", "es", "Basque" },
        { "gl", "glg", "es", "Galician" },
        { "sq", "alb sqi", "al", "Albanian" },
        { "mk", "mac mkd", "mk", "Macedonian" },
        { "be", "bel", "by", "Belarusian" },
        { "ka", "geo kat", "ge", "Georgian" },
        { "hy", "arm hye", "am", "Armenian" },
        { "az", "aze", "az", "Azerbaijani" },
        { "kk", "kaz", "kz", "Kazakh" },
        { "uz", "uzb", "uz", "Uzbek" },
        { "mn", "mon", "mn", "Mongolian" },
        { "fa", "per fas prs", "ir", "Persian" },
        { "ur", "urd", "pk", "Urdu" },
        { "ps", "pus", "af", "Pashto" },
        { "ku", "kur kmr", "iq", "Kurdish" },
        { "bn", "ben", "bd", "Bengali" },
        { "ta", "tam", "in", "Tamil" },
        { "te", "tel", "in", "Telugu" },
        { "ml", "mal", "in", "Malayalam" },
        { "kn", "kan", "in", "Kannada" },
        { "mr", "mar", "in", "Marathi" },
        { "gu", "guj", "in", "Gujarati" },
        { "pa", "pan", "in", "Punjabi" },
        { "ne", "nep", "np", "Nepali" },
        { "si", "sin", "lk", "Sinhala" },
        { "my", "bur mya", "mm", "Burmese" },
        { "km", "khm", "kh", "Khmer" },
        { "lo", "lao", "la", "Lao" },
        { "tl", "tgl fil", "ph", "Filipino" },
        { "sw", "swa swh", "ke", "Swahili" },
        { "am", "amh", "et", "Amharic" },
        { "so", "som", "so", "Somali" },
        { "ha", "hau", "ng", "Hausa" },
        { "yo", "yor", "ng", "Yoruba" },
        { "ig", "ibo", "ng", "Igbo" },
        { "zu", "zul", "za", "Zulu" },
        { "xh", "xho", "za", "Xhosa" },
        { "af", "afr", "za", "Afrikaans" },
        { "mt", "mlt", "mt", "Maltese" },
        { "lb", "ltz", "lu", "Luxembourgish" },
        { "fo", "fao", "fo", "Faroese" },
        { "tg", "tgk", "tj", "Tajik" },
        { "ky", "kir", "kg", "Kyrgyz" },
        { "tk", "tuk", "tm", "Turkmen" },
        { "tt", "tat", "ru", "Tatar" },
        { "yi", "yid", "", "Yiddish" },
        { "la", "lat", "va", "Latin" },
        { "eo", "epo", "", "Esperanto" },
        { "mi", "mao mri", "nz", "Maori" },
        { "sm", "smo", "ws", "Samoan" },
        { "haw", "", "us", "Hawaiian" },
        { "jv", "jav", "id", "Javanese" },
        { "su", "sun", "id", "Sundanese" },
        { "ht", "hat", "ht", "Haitian Creole" },
        { "qu", "que", "pe", "Quechua" },
        { "rw", "kin", "rw", "Kinyarwanda" },
        { "mg", "mlg", "mg", "Malagasy" },
        { "ceb", "", "ph", "Cebuano" },
        { "ug", "uig", "cn", "Uyghur" },
        { "or", "ori", "in", "Odia" },
        { "as", "asm", "in", "Assamese" },
        { "sd", "snd", "pk", "Sindhi" },
        { "dv", "div", "mv", "Dhivehi" },
    };
    private static final java.util.Map<String, String[]> BY = new java.util.HashMap<>();
    static {
        for (String[] l : LANGS) { BY.put(l[0], l); for (String a : l[1].split(" ")) if (!a.isEmpty()) BY.put(a, l); }
        BY.put("pob", BY.get("pt")); BY.put("pb", BY.get("pt")); BY.put("fil", BY.get("tl")); BY.put("iw", BY.get("he")); BY.put("yue", BY.get("zh"));
        BY.put("chs", BY.get("zh")); BY.put("cht", BY.get("zh")); BY.put("spl", BY.get("es")); BY.put("ea", BY.get("es"));
    }

    /** {iso code, country ("" when the language has no single flag), English name}, or null when nothing says the language */
    static String[] info(String tag, String text) {
        String t = tag == null ? "" : tag.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        String w = text == null ? "" : text.toLowerCase(Locale.ROOT);
        String[] l = null; String reg = "";
        if (!t.isEmpty() && !t.matches("und|unk|unknown|mis|mul|zxx|qaa|xx|none|other")) {
            String[] p = t.split("-");
            l = BY.get(p[0]);
            for (int i = 1; i < p.length; i++) if (p[i].matches("[a-z]{2}|\\d{3}|hans|hant")) { reg = p[i]; break; }
            if ("pob".equals(p[0]) || "pb".equals(p[0])) reg = "br";
            if ("spl".equals(p[0]) || "ea".equals(p[0])) reg = "419";
            if ("chs".equals(p[0])) reg = "hans"; if ("cht".equals(p[0])) reg = "hant"; if ("yue".equals(p[0])) reg = "hk";
        }
        if (l == null && !w.isEmpty()) {
            // the track's own name, only its first word: "English commentary" on a French track never reads English
            String head = w.split("\\s+·\\s+|[,;/(]")[0].trim();
            for (String[] x : LANGS) if (head.equals(x[3].toLowerCase(Locale.ROOT)) || head.startsWith(x[3].toLowerCase(Locale.ROOT) + " ")) { l = x; break; }
        }
        if (l == null) return null;
        String c = l[2];
        switch (l[0]) {
            case "en":
                if (reg.equals("gb") || reg.equals("uk") || w.contains("british")) c = "gb";
                else if (reg.matches("au|ca|ie|in|nz|za")) c = reg;
                break;
            case "es":
                if (reg.equals("es") || w.matches(".*(castil|castellano|spain|españa|european).*")) c = "es";
                else if (!reg.isEmpty() || w.matches(".*(latin|latino|latam|hispano|mexic).*")) c = reg.matches("ar|co|cl|pe|ve|cu|uy") ? reg : "mx";
                break;
            case "pt":
                if (reg.equals("br") || w.matches(".*(brazil|brasil|\\(br\\)).*")) c = "br";
                break;
            case "fr":
                if (reg.equals("ca") || w.matches(".*(canad|québ|queb|vfq).*")) c = "ca"; else if (reg.matches("be|ch")) c = reg;
                break;
            case "zh":
                if (reg.matches("hk|mo") || w.matches(".*(cantonese|hong ?kong).*")) c = "hk";
                else if (reg.matches("tw|hant") || w.contains("traditional")) c = "tw";
                break;
            case "de": if (reg.matches("at|ch")) c = reg; break;
            case "nl": if (reg.equals("be") || w.contains("flemish")) c = "be"; break;
            default: break;
        }
        return new String[] { l[0], c, l[3] };
    }
    /** the flag as emoji, or a globe */
    static String mark(String[] i) {
        if (i == null || i[1].length() != 2) return "\uD83C\uDF10";
        String c = i[1].toUpperCase(Locale.ROOT);
        return new String(Character.toChars(0x1F1E6 + c.charAt(0) - 'A')) + new String(Character.toChars(0x1F1E6 + c.charAt(1) - 'A'));
    }
    /** your language first, then A to Z by language, unnamed tracks last; the file's own order inside a language */
    static java.util.List<Engine.Track> sort(java.util.List<Engine.Track> in, String want) {
        String[] me = info(want == null || want.isEmpty() || "any".equals(want) ? Locale.getDefault().getLanguage() : want, "");
        final String mine = me == null ? "" : me[0];
        java.util.List<Engine.Track> out = new java.util.ArrayList<>(in);
        java.util.Collections.sort(out, (a, b) -> {
            String[] x = info(a.lang, a.label), y = info(b.lang, b.label);
            if (x == null || y == null) return x != null ? -1 : y != null ? 1 : 0;
            boolean xm = x[0].equals(mine), ym = y[0].equals(mine);
            if (xm != ym) return xm ? -1 : 1;
            int k = x[2].compareTo(y[2]); if (k != 0) return k;
            boolean xd = x[1].equals(BY.get(x[0])[2]), yd = y[1].equals(BY.get(y[0])[2]); // the language's usual flag before its regions
            return xd != yd ? (xd ? -1 : 1) : x[1].compareTo(y[1]);
        });
        return out;
    }
}
