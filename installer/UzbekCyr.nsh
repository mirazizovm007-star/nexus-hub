;Language: Uzbek (1091)
;Translation updated by Emil Garipov [emil.garipov@gmail.com] 

!insertmacro LANGFILE "UzbekCyr" = "Ўзбекча" "Uzbek"

!ifdef MUI_WELCOMEPAGE
  ${LangFileString} MUI_TEXT_WELCOME_INFO_TITLE "Сизни ўрнатиш дастур табриклайди $(^NameDA)"
  ${LangFileString} MUI_TEXT_WELCOME_INFO_TEXT "Бу дастур сизнинг компутерингизга $(^NameDA) дастурни ўрнатади.$\r$\n$\r$\nЎрнатишдан олдин ишлаётган барча иловаларни ёпиш тавсия этилади. Бу ўрнатувчи дастурга компютерни қайта юкламасдан системали файлларни янгилаш имконини беради.$\r$\n$\r$\n$_CLICK"
!endif

!ifdef MUI_UNWELCOMEPAGE
  ${LangFileString} MUI_UNTEXT_WELCOME_INFO_TITLE "Сизни $(^NameDA)ни ўчириш дастури табриклайди"
  ${LangFileString} MUI_UNTEXT_WELCOME_INFO_TEXT "Бу дастур $(^NameDA)ни сизнинг компютерингиздан ўчиради.$\r$\n$\r$\nЎчиришдан олдин $(^NameDA) дастурни ишламаётганлигини аниқланг.$\r$\n$\r$\n$_CLICK"
!endif

!ifdef MUI_LICENSEPAGE
  ${LangFileString} MUI_TEXT_LICENSE_TITLE "Лисензион келишув"
  ${LangFileString} MUI_TEXT_LICENSE_SUBTITLE "$(^NameDA) дастурини ўрнатишдан олдин лисензион келишув билан танишиб чикинг."
  ${LangFileString} MUI_INNERTEXT_LICENSE_BOTTOM "Агар келишув шартларига рози бўлсангиз «Qabul kilaman» tugmasini bosing.Dasturni o'rnatish uchun,kelishuv shartlarini qabul qilish kerak."
  ${LangFileString} MUI_INNERTEXT_LICENSE_BOTTOM_CHECKBOX "Агар сиз келишув шартларини қабул килсангиз,байроқчани жойлаштиринг. Дастурни ўрнатиш учун келисув шартларини қабул қилиш керак. $_CLICK"
  ${LangFileString} MUI_INNERTEXT_LICENSE_BOTTOM_RADIOBUTTONS "Келишув шартларини қабул қилсангиз қуида таклиф этилганлардан биринчи вариантни танланг. Дастурни ўрнатиш учун келисув шартларини қабул қилиш керак. $_CLICK"
!endif

!ifdef MUI_UNLICENSEPAGE
  ${LangFileString} MUI_UNTEXT_LICENSE_TITLE "Лисензион келишув"
  ${LangFileString} MUI_UNTEXT_LICENSE_SUBTITLE "$(^NameDA)ни ўчиришдан олдин лесинзион келишув билан танишинг."
  ${LangFileString} MUI_UNINNERTEXT_LICENSE_BOTTOM "Агар сиз келишув шартлариниқабул қилсангиз «Qabul qilaman» tugmasini bosing. O'chirish uchun kelishuv shartlarini qabul qilishingiz kerak. $_CLICK"
  ${LangFileString} MUI_UNINNERTEXT_LICENSE_BOTTOM_CHECKBOX "Агар шартларни қабул қилсангиз, байроқчани ўрнатинг.Ўчириш учун келишув шартларини қабул қилишингиз керак. $_CLICK"
  ${LangFileString} MUI_UNINNERTEXT_LICENSE_BOTTOM_RADIOBUTTONS "Келишув шартларини қабул қилсангиз, таклиф этилганлардан биринчи вариантни танланг.Ўчириш учун келишув шартларини қабул қилишингиз керак. $_CLICK"
!endif

!ifdef MUI_LICENSEPAGE | MUI_UNLICENSEPAGE
  ${LangFileString} MUI_INNERTEXT_LICENSE_TOP "Матн бўича силгиш учун «PageUp» va «PageDown» tugmasidan foydalaning."
!endif

!ifdef MUI_COMPONENTSPAGE
  ${LangFileString} MUI_TEXT_COMPONENTS_TITLE "Ўрнатилаётган дастур компонентлари"
  ${LangFileString} MUI_TEXT_COMPONENTS_SUBTITLE "$(^NameDA) дастурнинг ўзингизга керак бўлган компонентасини танланг."
!endif

!ifdef MUI_UNCOMPONENTSPAGE
  ${LangFileString} MUI_UNTEXT_COMPONENTS_TITLE "Дастур компонентлари"
  ${LangFileString} MUI_UNTEXT_COMPONENTS_SUBTITLE "$(^NameDA)нинг ўчириш керак бўлган компонентларини танланг."
!endif

!ifdef MUI_COMPONENTSPAGE | MUI_UNCOMPONENTSPAGE
  ${LangFileString} MUI_INNERTEXT_COMPONENTS_DESCRIPTION_TITLE "Тасвир"
  !ifndef NSIS_CONFIG_COMPONENTPAGE_ALTERNATIVE
    ${LangFileString} MUI_INNERTEXT_COMPONENTS_DESCRIPTION_INFO "Сичқончанинг курсорини компонент тасвирини ўқиш учун устига қуйинг."
  !else
    ${LangFileString} MUI_INNERTEXT_COMPONENTS_DESCRIPTION_INFO "Тасвирини ўқиш ўчун, компонентни танланг."
  !endif
!endif

!ifdef MUI_DIRECTORYPAGE
  ${LangFileString} MUI_TEXT_DIRECTORY_TITLE "Папкани танлаш"
  ${LangFileString} MUI_TEXT_DIRECTORY_SUBTITLE "NEXUS HUB ўрнатиладиган папка."
!endif

!ifdef MUI_UNDIRECTORYPAGE
  ${LangFileString} MUI_UNTEXT_DIRECTORY_TITLE "Ўчириладиган папкани танлаш"
  ${LangFileString} MUI_UNTEXT_DIRECTORY_SUBTITLE "$(^NameDA) ўчириладиган папкасини кўрсатинг."
!endif

!ifdef MUI_INSTFILESPAGE
  ${LangFileString} MUI_TEXT_INSTALLING_TITLE "Ўрнатилмоқда"
  ${LangFileString} MUI_TEXT_INSTALLING_SUBTITLE "Кутинг, файллар кўчирилмоқда."
  ${LangFileString} MUI_TEXT_FINISH_TITLE "Тайёр"
  ${LangFileString} MUI_TEXT_FINISH_SUBTITLE "Ўрнатиш тугади."
  ${LangFileString} MUI_TEXT_ABORT_TITLE "Ўрнатиш тўхтатилди"
  ${LangFileString} MUI_TEXT_ABORT_SUBTITLE "Ўрнатиш охиригача бажарилмади."
!endif

!ifdef MUI_UNINSTFILESPAGE
  ${LangFileString} MUI_UNTEXT_UNINSTALLING_TITLE "Ўчирилмоқда"
  ${LangFileString} MUI_UNTEXT_UNINSTALLING_SUBTITLE "Кутинг, файллар ўчирилмоқда."
  ${LangFileString} MUI_UNTEXT_FINISH_TITLE "Тайёр"
  ${LangFileString} MUI_UNTEXT_FINISH_SUBTITLE "Дастур ўчирилди."
  ${LangFileString} MUI_UNTEXT_ABORT_TITLE "Ўчириш тўхтатилди"
  ${LangFileString} MUI_UNTEXT_ABORT_SUBTITLE "Ўчириш охиригача бажарилмади."
!endif

!ifdef MUI_FINISHPAGE
  ${LangFileString} MUI_TEXT_FINISH_INFO_TITLE "NEXUS HUB ўрнатилди"
  ${LangFileString} MUI_TEXT_FINISH_INFO_TEXT "Ойнани ёпиш учун «Тайёр» тугмасини босинг."
  ${LangFileString} MUI_TEXT_FINISH_INFO_REBOOT "Компьютерни қайта ишга туширинг."
!endif

!ifdef MUI_UNFINISHPAGE
  ${LangFileString} MUI_UNTEXT_FINISH_INFO_TITLE "$(^NameDA)ни ўчириш дастури ўз ишини тугатди."
  ${LangFileString} MUI_UNTEXT_FINISH_INFO_TEXT "Ойнани ёпиш учун «Тайёр» тугмасини босинг."
  ${LangFileString} MUI_UNTEXT_FINISH_INFO_REBOOT "$(^NameDA) дастурини ўчиришни тугатиш учун компютерни қайта юклаш керак.шу ишни хозир бажарасизми?"
!endif

!ifdef MUI_FINISHPAGE | MUI_UNFINISHPAGE
  ${LangFileString} MUI_TEXT_FINISH_REBOOTNOW "Ҳозир қайта ишга тушириш"
  ${LangFileString} MUI_TEXT_FINISH_REBOOTLATER "Кейинроқ"
  ${LangFileString} MUI_TEXT_FINISH_RUN "NEXUS HUB дастурини очиш"
  ${LangFileString} MUI_TEXT_FINISH_SHOWREADME "&Прочти"
  ${LangFileString} MUI_BUTTONTEXT_FINISH "&Тайёр"
!endif

!ifdef MUI_STARTMENUPAGE
  ${LangFileString} MUI_TEXT_STARTMENU_TITLE "Папка «Ïóñê» menyusida"
  ${LangFileString} MUI_TEXT_STARTMENU_SUBTITLE "Дастур белгиларини жойлаштириш учун «Ïóñê» menyusidan papka tanlang."
  ${LangFileString} MUI_INNERTEXT_STARTMENU_TOP "«Ïóñê» menyusidan dastur belgilari joylashadigan papka tanlang. Siz papkaning boshqa ismini kiritishingiz mumkin"
  ${LangFileString} MUI_INNERTEXT_STARTMENU_CHECKBOX "Белгилар яратилмасин"
!endif

!ifdef MUI_UNCONFIRMPAGE
  ${LangFileString} MUI_UNTEXT_CONFIRM_TITLE "NEXUS HUB дастурини ўчириш"
  ${LangFileString} MUI_UNTEXT_CONFIRM_SUBTITLE "Дастур компьютердан ўчирилади."
!endif

!ifdef MUI_ABORTWARNING
  ${LangFileString} MUI_TEXT_ABORTWARNING "Ҳақиқатдан ҳам сиз $(^Name)ни ўрнатишни бекор қилмоқчимисиз?"
!endif

!ifdef MUI_UNABORTWARNING
  ${LangFileString} MUI_UNTEXT_ABORTWARNING "$(^Name)ни ўчириш жараёнини бекор қилмоқчисизми?"
!endif
