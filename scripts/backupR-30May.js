/**
 * middleware/usb-dsc-generate-document
 * middleware/usb-dsc-sign
 *
 * Payloads : 
 * {
    "titleList": [
        {
            "ownerName": "Saman Publications",
            "titleId": "09605033-a4cc-4a6d-9c09-00d9a6acf89e",
            "regTypeVerification": "NR",
            "editionCount": 0,
            "titleNameList": [
                {
                    "id": 928433,
                    "probability": 80,
                    "probabilityCriteria": "Title availablity possible",
                    "titleName": "Doomsday News",
                    "action": "Verify",
                    "actionReason": "ok",
                    "other": null,
                    "similarTitle": null,
                    "actionSummary": [
                        {
                            "actionRole": "SO",
                            "action": "Verify",
                            "actionReason": "ok",
                            "patchValue": null
                        },
                        {
                            "actionRole": "PRG",
                            "action": "Verify",
                            "actionReason": "ok",
                            "patchValue": null
                        }
                    ],
                    "criteriaType": "AV",
                    "isRejected": false,
                    "rejectReasonList": [
                        {
                            "uuid": null,
                            "id": "973",
                            "value": "Not Recommended",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1022",
                            "value": "An individual cannot have more than 5 titles verified in his/her name.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1023",
                            "value": "The titles which are already verified and registered but are in the category of the titles falling under clauses 18(a), 18(i), 18(k), 18(n), 18(o), and 18(x) will not be considered for new editions and/or for change in ownership. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1024",
                            "value": "Titles is same or similar to a prominent foreign newspaper /magazine.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1025",
                            "value": "Spelling difference/ spelling incorrect.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1026",
                            "value": "Title contains names of Government Departments, Government Organizations, Foreign Governments, International Organizations viz. UN, WHO, ILO, etc. suggest a misleading association with them.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1027",
                            "value": "Titles attributes association with public welfare schemes of Central/State Governments or its organizations / local bodies.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1028",
                            "value": "Titles uses words like ad/advertisement, classifieds, tender, real estate, press, calendar, panchaang, matrimonial, yellow pages/page (generally prefixed with white, pink etc.), guide, diary, gist, fact sheet, bulletin, pamphlet, brochure, directory etc.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1029",
                            "value": "The proposed titles contain abbreviations or acronyms eg. B2B, A2Z etc. This is  against the guidelines. Therefore the proposed titles are rejected. You are required to apply a fresh.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1030",
                            "value": "Titles contains any form of signs and symbols including pictographs, videograms, hallmarks, logos, monograms, abbreviations, phonograms, emojis etc Titles contains non-alpha-numeric characters viz. pictures or symbols.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1031",
                            "value": "The name of the applicant is not permitted in Titles. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "961",
                            "value": "Similarity with the titles",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1032",
                            "value": "Title is absurd and meaningless. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1033",
                            "value": "Mathematical symbols like +, * etc. cannot  be used in the Title. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1034",
                            "value": "Title options with meaningless addition of numerals to an existing or new title",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1035",
                            "value": "Title is a meaningless combination of words ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1036",
                            "value": "Title is having negative religious connotations.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1037",
                            "value": "Title is obscene and can be offensive to public sentiments.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1038",
                            "value": "Titles seems have to negative connotations or can be misused ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1039",
                            "value": "Title with words like crime and corruption.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1040",
                            "value": "Titles using words like Employment/ Rozgar/ Career/ Job/ Naukri etc. can not be registered for individual applicants.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1041",
                            "value": "Titles in violation of “The Emblem and Name (Prevention of improper use) Act, 1950.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "962",
                            "value": "Your Suggested title options could not be verified due to Similarity with the following titles: Dainik Jagran (UP/HIN),Times of India (UP/ENG), Hindustan Times ( UP/HIN)",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1042",
                            "value": "Titles which are the same or similar to any national symbol, national motto or give an impression of misleading association with Central Government/ State Governments/ Local bodies.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1043",
                            "value": "Titles uses the name of a regulatory/ enforcement agencies in the country viz. ‘Police’, ‘Bureau’, ‘Investigation Department’, ‘Vigilance’, ‘CID’, ‘CBI’, defence establishment etc. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1044",
                            "value": "Title in the names of present / former President and Prime Minister of the country, present Governor and Chief Minister of the State in which the publication is being registered, present Chief Justice of India, Comptroller and Auditor General and Chief Election Commissioner.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1045",
                            "value": "Title contains the name of national leaders or resembling names of prominent national leaders, Heads of Government, and functionaries of Central and State governments cannot be verified. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1046",
                            "value": "Title is a combination of the titles of existing registered newspapers. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1047",
                            "value": "Titles contains the same words of an existing Title (In the same or in different order)",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1048",
                            "value": "Title formed by suffixing or prefixing the words relating to City, State, Periodicities, Language, prepositions/adjectives, articles (A, An, The) etc., \r\n   to an existing Title is against the guidelines under the PRP Act 2023. Therefore the proposed title is rejected.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1049",
                            "value": "Title formed by prefixing or suffixing the periodicity or the language of the proposed publication to an already existing Title",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1050",
                            "value": "Content seems to be solely aimed at competitive examinations or study material/coaching material.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1051",
                            "value": "Title is phonetic similar to an existing title. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "963",
                            "value": "Your suggested title options can not be verified because the proposed titles are not allowed as per the guidelines.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1052",
                            "value": "Title options with words like Sarkar, Government, Parliament, Proceedings, Rebel, and Rebellion etc. can not be verified unless applied by the entity concerned.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1053",
                            "value": "Title options with a proper noun (name of a particular person/name of applicant) as a part of it cannot be entertained.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1054",
                            "value": "Root/generic/single words like Manthan, Darpan, Chronology, Inspire, Success, Khulasa, Rahasya, Katha, Herald, Batkahi, Nukkad, Crossroads, etc. can not be verified. ",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1055",
                            "value": "Registration of Journals is not allowed under the PRP Act 2023.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1056",
                            "value": "Uploaded document (PAN/ GST/ Photo ID proof etc.) not matching with the data entered in the portal.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1017",
                            "value": "The publication content is not for a newspaper/ current affairs magazine.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1129",
                            "value": "Similarity with a title in the same state",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1120",
                            "value": "Similarity with a title in the same language",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1121",
                            "value": "Not a Periodical as Defined under Section 2(g)",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1122",
                            "value": "Title Does Not Align with Objective",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1123",
                            "value": "Violation of National or Public Interests",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1130",
                            "value": "Violation of Bilingual/Multilingual Conditions",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1088",
                            "value": "Violation of Bilingual/Multilingual Conditions",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1089",
                            "value": "Outstanding Penalties or Non-Filing of Annual Statements",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1090",
                            "value": "Title Non-Transferable due to an incomplete period of existing ownership",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1091",
                            "value": "Prohibited New Editions",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1092",
                            "value": "Misleading Association with Foreign Countries or Places",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1018",
                            "value": "Not recommended by Specified Authority under the PRP Act 2023.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1093",
                            "value": "Failure to Publish Existing Registered Periodicals",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1094",
                            "value": "Spelling Errors in Application",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1095",
                            "value": "Prohibited Applicant Category",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1096",
                            "value": "Title Already Registered with TV/Radio",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1097",
                            "value": "Conflict with Well-Known Titles",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1098",
                            "value": "Language Mismatch in Title",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1099",
                            "value": "Violation of Legal Provisions",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1100",
                            "value": "Misleading Association with Government/Organizations",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1101",
                            "value": "Association with Government Schemes",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1102",
                            "value": "Use of Restricted Words",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1019",
                            "value": "Same/similar title exists in the same state.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1103",
                            "value": "Use of Abbreviations or Acronyms",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1104",
                            "value": "Use of Numerals, Symbols, or Signs",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1105",
                            "value": "Individual-Centric Titles",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1106",
                            "value": "Absurd or Meaningless Titles",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1107",
                            "value": "Religious or Obscene Content",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1108",
                            "value": "Titles Suggesting Crime or Corruption",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1109",
                            "value": "Misleading Association with National Symbols/Governments",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1110",
                            "value": "Reference to Regulatory Agencies",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1111",
                            "value": "Use of Names of National Leaders",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1112",
                            "value": "Similarity to Existing Titles",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1020",
                            "value": "Same/similar title exists in the same language.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1113",
                            "value": "Phonetic Similarity",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1114",
                            "value": "Generic or Root Words",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1115",
                            "value": "Modification of Title Not Allowed",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1116",
                            "value": "Content Not Matching Registered Category",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1117",
                            "value": "Government Department Titles",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1118",
                            "value": "Non-Compliance with Masthead Formatting",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1021",
                            "value": "Annual Statement/ Penalty is pending on a periodical owned by the owner.",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        },
                        {
                            "uuid": null,
                            "id": "1084",
                            "value": "Other",
                            "roleLevel": null,
                            "regsiterId": null,
                            "titleName": null,
                            "registrationNumber": null,
                            "applicationNumber": null,
                            "designation": null,
                            "roleKey": null
                        }
                    ],
                    "actionReasonSearch": ""
                }
            ],
            "isChecked": true,
            "role": "ROLE_PR_TITLE",
            "publicationProposedLanguage": [
                {
                    "id": 25,
                    "value": "Bhojpuri",
                    "applicationNumbervalue": null,
                    "status": null,
                    "count": null,
                    "pinCode": null,
                    "stateId": null,
                    "districtId": null,
                    "countryId": null,
                    "city": null,
                    "uuid": null,
                    "printerName": null,
                    "approvalCode": null,
                    "approvalValue": null,
                    "topic": null,
                    "topicCode": null,
                    "code": null,
                    "isActive": null,
                    "titleId": null,
                    "registerId": null,
                    "titleName": null,
                    "previosTitleId": null,
                    "regNo": null,
                    "rejectionReference": null,
                    "rejectionDescription": null,
                    "oldregisterId": null
                }
            ],
            "dlStatus": false,
            "registerId": "de54b444-69b4-4a6f-8c93-bfbfc3fb7d74",
            "isOldRecord": null,
            "fileId": null,
            "fileName": null,
            "remark": null,
            "isWithDm": true
        }
    ],
    "moduleName": "PRList",
    "requestDate": "02/01/2025",
    "stateId": 10
}
    RV.1927
 */
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const { exec } = require('child_process');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const { X509Certificate } = require('crypto');
const forge = require('node-forge');
const axios = require('axios')
const {
  PDFDocument,
  rgb,
  StandardFonts,
  PDFName,
  PDFNumber,
  PDFHexString,
  PDFString,
  PDFArray,
} = require('pdf-lib');
const cors = require('cors');
const app = express();
app.use(cors({
  origin: '*',
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const tempDscPath = path.resolve('C:\\tempDsc');
    try {
      await fs.promises.mkdir(tempDscPath, { recursive: true });
      cb(null, tempDscPath);
    } catch (err) {
      cb(new Error(`Failed to create tempDsc folder: ${err.message}`));
    }
  },
  filename: (req, file, cb) => {
    cb(null, 'Registration.pdf');
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = "USB_DSC" }) {
  const tempDscPath = path.resolve('C:\\tempDsc');
  async function ensureTempDscFolder() {
    try {
      await fs.promises.mkdir(tempDscPath, { recursive: true });
    } catch (err) {
      console.error('❌ Failed to create tempDsc folder:', err.message);
    }
  }
  await ensureTempDscFolder();
  function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      const scriptPath = 'C:\\tempDsc\\signer.ps1';
      const shell = {
        win32: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
        darwin: 'pwsh',
        linux: 'pwsh',
      }[process.platform];

      const command = `${shell} -ExecutionPolicy Bypass -File "${scriptPath}" -DataToSign "${dataToSign}"`;

      exec(command, (error, stdout, stderr) => {
        if (error) {
          return reject(`❌ exec error: ${error.message}`);
        }
        if (stderr && stderr.trim() !== '') {
          return reject(`❌ stderr: ${stderr}`);
        }
        try {
          const signatureInfo = JSON.parse(stdout);
          if (signatureInfo && signatureInfo.signedData) {
            return resolve(signatureInfo);
          } else {
            return reject("❌ Missing or malformed signature data in PowerShell output.");
          }
        } catch (parseError) {
          return reject(`❌ Error parsing PowerShell output: ${parseError.message}`);
        }
      });
    });
  }


  async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
    const existingPdfBytes = fs.readFileSync(pdfPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
     const pages = pdfDoc.getPages();
    const signaturePage = pages[pages.length - 1];
    const tickImageBytes = fs.readFileSync(path.join(__dirname, 'checkmark.png'));
    const tickImage = await pdfDoc.embedPng(tickImageBytes);
    const { width } = signaturePage.getSize();
    const boxWidth = 169;
    const boxHeight = 89;
    const boxX = width - boxWidth - 57;
    const boxY = 300;
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = String(now.getFullYear());
    const dateStr = `${day}-${month}-${year}`;
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${hours}:${minutes}:${seconds}`;
    const padding = 20;
    const lineHeight = 18;
    const textSize = 13;
    const signedByWidth = helveticaBold.widthOfTextAtSize("Digitally Signed by", textSize);
    const nameWidth = helveticaBold.widthOfTextAtSize(certificateInfo.cnName || "Unknown", textSize);
    const dateWidth = helveticaBold.widthOfTextAtSize(`Date: ${dateStr}`, textSize);
    const timeWidth = helveticaBold.widthOfTextAtSize(timeStr, textSize);
    const maxTextWidth = Math.max(signedByWidth, nameWidth, dateWidth, timeWidth);
    const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
    const dynamicHeight = 4 * lineHeight + 30;
    signaturePage.drawRectangle({
      x: boxX,
      y: boxY,
      width: dynamicWidth,
      height: dynamicHeight,
      borderColor: rgb(0, 0.5, 0),
      borderWidth: 2,
      color: rgb(0.95, 1, 0.95),
    });
    signaturePage.drawImage(tickImage, {
      x: boxX + 8,
      y: boxY + dynamicHeight - 28,
      width: 25,
      height: 16,
    });
    signaturePage.drawText(`Digitally Signed by`, {
      x: boxX + 40,
      y: boxY + dynamicHeight - 20,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(certificateInfo.cnName || "Unknown", {
      x: boxX + 40,
      y: boxY + dynamicHeight - 35,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(`Date: ${dateStr}`, {
      x: boxX + 40,
      y: boxY + dynamicHeight - 50,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(timeStr, {
      x: boxX + 40,
      y: boxY + dynamicHeight - 65,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    const linkAnnotation = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
      Border: [0, 0, 0],
    });
    const linkRef = pdfDoc.context.register(linkAnnotation);
    const annots = signaturePage.node.get(PDFName.of('Annots'));
    if (annots) {
      annots.push(linkRef);
    } else {
      signaturePage.node.set(PDFName.of('Annots'), pdfDoc.context.obj([linkRef]));
    }

    const pdfBytes = await pdfDoc.save();
    fs.writeFileSync(outputPath, pdfBytes);
    console.log("Digital Signature Inprogress ............✅");
  }
  try {
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
  } catch (err) {
    console.error('❌ Signing process failed: contact to Admin', err);
  }
}
async function signPdfWithCert() {
  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    if (isNaN(date)) return '';
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    const hours = String(date.getUTCHours()).padStart(2, '0');
    const minutes = String(date.getUTCMinutes()).padStart(2, '0');
    const seconds = String(date.getUTCSeconds()).padStart(2, '0');

    const offsetMinutes = -date.getTimezoneOffset();
    const offsetSign = offsetMinutes >= 0 ? '+' : '-';
    const offsetHours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
    const offsetMins = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
    return `D:${year}${month}${day}${hours}${minutes}${seconds}${offsetSign}${offsetHours}'${offsetMins}'`;
  };

  class PDFArrayCustom extends PDFArray {
    static withContext(context) {
      return new PDFArrayCustom(context);
    }

    clone(context) {
      const clone = PDFArrayCustom.withContext(context || this.context);
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        clone.push(this.array[idx]);
      }
      return clone;
    }

    toString() {
      let arrayString = "[";
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        arrayString += this.get(idx).toString();
        if (idx < len - 1) arrayString += " ";
      }
      arrayString += "]";
      return arrayString;
    }

    sizeInBytes() {
      let size = 2;
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        size += this.get(idx).sizeInBytes();
        if (idx < len - 1) size += 1;
      }
      return size;
    }

    copyBytesInto(buffer, offset) {
      const initialOffset = offset;
      buffer[offset++] = require('pdf-lib').CharCodes.LeftSquareBracket;
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        offset += this.get(idx).copyBytesInto(buffer, offset);
        if (idx < len - 1) buffer[offset++] = require('pdf-lib').CharCodes.Space;
      }
      buffer[offset++] = require('pdf-lib').CharCodes.RightSquareBracket;
      return offset - initialOffset;
    }
  }

  class SignPDF {
    constructor(pdfFile, certFile, certInfo = {}) {
      this.pdfDoc = fs.readFileSync(pdfFile);
      this.certificate = fs.readFileSync(certFile);
      this.certInfo = certInfo;
    }

    async signPDF() {
      let newPDF = await this._addPlaceholder();
      newPDF = SignPdf.sign(newPDF, this.certificate);
      return newPDF;
    }

    async _addPlaceholder() {
      const loadedPdf = await PDFDocument.load(this.pdfDoc);
      const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
      const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
      const pages = loadedPdf.getPages();
      const signaturePage = pages[pages.length - 1];
      const signaturePlaceholder = PDFHexString.of('A'.repeat(8000));


      const { width } = signaturePage.getSize();
      const boxWidth = 169;
      const boxHeight = 89;
      const boxX = width - boxWidth - 57;
      const boxY = 300;
      const padding = 20;
      const lineHeight = 18;
      const textSize = 13;
      const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = String(now.getFullYear());
      const dateStr = `${day}-${month}-${year}`;
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const timeStr = `${hours}:${minutes}:${seconds}`;
      const signedByWidth = helveticaBold.widthOfTextAtSize("Digitally Signed by", textSize);
      const nameWidth = helveticaBold.widthOfTextAtSize(this.certInfo.cnName || "Unknown", textSize);
      const dateWidth = helveticaBold.widthOfTextAtSize(`Date: ${dateStr}`, textSize);
      const timeWidth = helveticaBold.widthOfTextAtSize(timeStr, textSize);
      const maxTextWidth = Math.max(signedByWidth, nameWidth, dateWidth, timeWidth);
      const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
      const dynamicHeight = 4 * lineHeight + 30;

      ByteRange.push(PDFNumber.of(0));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));


      let validFrom = this.certInfo.validFrom;
      let validTo = this.certInfo.validTo;
      let cnName = this.certInfo.cnName || 'Unknown';
      try {

        const p12Asn1 = forge.asn1.fromDer(this.certificate.toString('binary'));
        const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, '');
        const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
        const cert = certBags[forge.pki.oids.certBag][0].cert;
        validFrom = cert.validity.notBefore.toISOString();
        validTo = cert.validity.notAfter.toISOString();
        const subject = cert.subject.getField('CN');
        cnName = subject ? subject.value : 'Unknown';
        const now = new Date();
        if (new Date(validFrom) > now || new Date(validTo) < now) {
          throw new Error('Certificate is not currently valid');
        }
      } catch (err) {
        console.error('❌ Certificate validation error:', err.message);
        validFrom = validFrom || new Date().toISOString();
        validTo = validTo || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      }
      const formattedValidFrom = formatDate(validFrom);
      const formattedValidTo = formatDate(validTo);
      const formattedNow = formatDate(now);
      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: signaturePlaceholder,
        Reason: PDFString.of('Digitally Signed'),
        Name: PDFString.of(cnName),
        M: PDFString.of(formattedNow),
        ValidFrom: PDFString.of(formattedValidFrom),
        ValidTo: PDFString.of(formattedValidTo),
      });
      const signatureDictRef = loadedPdf.context.register(signatureDict);
      const widgetDict = loadedPdf.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Sig',
        Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
        V: signatureDictRef,
        T: PDFString.of('Digital Signature'),
        F: PDFNumber.of(132),
        P: signaturePage.ref,
        AP: loadedPdf.context.obj({
          N: signatureDictRef,
        }),
      });
      const widgetDictRef = loadedPdf.context.register(widgetDict);
      const pageAnnots = signaturePage.node.lookup(PDFName.of('Annots'));
      if (pageAnnots) {
        pageAnnots.push(widgetDictRef);
      } else {
        signaturePage.node.set(PDFName.of('Annots'), loadedPdf.context.obj([widgetDictRef]));
      }
      let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm'));
      if (!acroForm) {
        acroForm = loadedPdf.context.obj({
          SigFlags: PDFNumber.of(3),
          Fields: loadedPdf.context.obj([widgetDictRef]),
        });
        loadedPdf.catalog.set(PDFName.of('AcroForm'), loadedPdf.context.register(acroForm));
      } else {
        let fields = acroForm.lookup(PDFName.of('Fields'));
        if (fields instanceof PDFArray) {
          if (!fields.includes(widgetDictRef)) {
            fields.push(widgetDictRef);
          }
        } else {
          fields = loadedPdf.context.obj([widgetDictRef]);
        }
        acroForm.set(PDFName.of('Fields'), fields);
        if (!acroForm.lookup(PDFName.of('SigFlags'))) {
          acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
        }
      }
      const pdfBytes = await loadedPdf.save({ useObjectStreams: false });
      return SignPDF.unit8ToBuffer(pdfBytes);
    }
    static unit8ToBuffer(unit8) {
      let buf = Buffer.alloc(unit8.byteLength);
      const view = new Uint8Array(unit8);
      for (let i = 0; i < buf.length; ++i) {
        buf[i] = view[i];
      }
      return buf;
    }
  }
  try {
    const pdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');
    const certPath = path.resolve('C:\\tempDsc\\certMan1.p12');
    await fs.promises.access(certPath, fs.constants.R_OK);
    const pdfBuffer = new SignPDF(pdfPath, certPath, {
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      cnName: "Digital Signer",
    });
    const signedDocs = await pdfBuffer.signPDF();
    const pdfName = `C:\\tempDsc\\DigitalSignatureDocument.pdf`;
    fs.writeFileSync(pdfName, signedDocs);
  } catch (err) {
    console.error({
      status: 500,
      error: `Failed to sign PDF: ${err.message}`,
    });
    throw err;
  }
}

app.post('/middleware/usb-dsc-generate-document-backup', async (req, res) => {
  try {
    const { pdfBase64 } = req.body;
    if (!pdfBase64) {
      return res.status(400).json({ status: false, message: 'No PDF base64 string provided' });
    }
    const outputDir = path.resolve('C:/tempDsc');
    const outputFileName = 'unsignedDoc.pdf';
    const outputPath = path.join(outputDir, outputFileName);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    const base64Data = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
    fs.writeFileSync(outputPath, Buffer.from(base64Data, 'base64'));
    console.log(`✅ PDF saved as unsignedDoc.pdf at: ${outputPath}`);
    res.status(200).json({
      status: true,
      message: 'PDF saved successfully as unsignedDoc.pdf',
      path: outputPath,
    });
  } catch (err) {
    console.error('❌ Error saving PDF:', err.message);
    res.status(500).json({
      status: false,
      message: 'The digital signature could not be completed, please try again.',
      error: err.message,
    });
  }
})

app.post('/middleware/usbDscSign-backup', async (req, res) => {
  try {
    const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');
    
    if (!inputPdfPath) {
      return res.json({
        status: false,
        code: 500,
        data: "",
        message: 'Failed to sign pdf, try again',
      })
    }
    console.log("Middleware Connected Successfully .........✅");
    await signPdfWithUsbToken({
      inputPdfPath,
      outputPdfPath,
      dataToSign: 'USB_DSC',
    });
    await new Promise((resolve) => {
      setTimeout(async () => {
        await signPdfWithCert();
        resolve();
      }, 60 * 350);
    });

    await fs.promises.access(outputPdfPath);
    res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'USB Signed Document Stored on Server Successfully',
    });
    console.log({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'USB Signed Document Stored on Server Successfully',
    })
    const pdfBuffer = fs.readFileSync(outputPdfPath);
    const base64String = pdfBuffer.toString('base64');
    const base64WithMime = `data:application/pdf;base64,${base64String}`;

    /**
     * call java apis and stored on the clouds 
     */

    // console.log(base64WithMime); // or return it in a response
  } catch (err) {
    console.error('❌ Route error:', err.message);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'USB Signed Document Could Not be Stored on Server due to Technical Error',
      error: err.message,
    });
  }
});


app.post('/middleware/usbDscSign', async (req, res) => {
  try {
    const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');
    
    if (!inputPdfPath) {
      return res.json({
        status: false,
        code: 500,
        data: "",
        message: 'Failed to sign pdf, try again',
      });
    }
    console.log("Middleware Connected Successfully .........✅");
    await signPdfWithUsbToken({
      inputPdfPath,
      outputPdfPath,
      dataToSign: 'USB_DSC',
    });
    
    
   

    await fs.promises.access(outputPdfPath);
  let cnName = '';
  const certDataPath = path.resolve('C:\\tempDsc\\certs\\data.json');
  const certData = await fs.promises.readFile(certDataPath, 'utf-8');
   const json = JSON.parse(certData);
   cnName = json.cnName || 'Unknown';

    res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'USB Signed Document Stored on Server Successfully',
      cnName: cnName
    });
    console.log({
      status: true,
      code: 200,
      data: outputPdfPath,
      cnName: cnName,
      message: 'USB Signed Document Stored on Server Successfully',
    });

    const pdfBuffer = fs.readFileSync(outputPdfPath);
    const base64String = pdfBuffer.toString('base64');
    const base64WithMime = `data:application/pdf;base64,${base64String}`;

    /**
     * call generate api to get documentId 
     * call another java2 api and pass cnName + base64 + signId 
     * 
     * cnName + base64 + signId
     */
    

  } catch (err) {
    console.error('❌ Route error:', err.message);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'USB Signed Document Could Not be Stored on Server due to Technical Error',
      error: err.message,
    });
  }
});

app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
    const { tokenId, titleList, moduleName, requestDate, stateId } = req.body;

    // Step 1: Validate inputs
    if (!tokenId) {
        return res.status(400).json({
            status: false,
            message: 'Missing tokenId in request body',
            error: 'tokenId is required'
        });
    }

    if (!titleList || !Array.isArray(titleList) || titleList.length === 0) {
        return res.status(400).json({
            status: false,
            message: 'Invalid or missing titleList in request body',
            error: 'titleList must be a non-empty array'
        });
    }

    try {
        // Step 2: Call API 1 to generate PDF
        const api1Response = await axios.post(
            'http://192.168.2.57:7081/dsc/generatePdf',
            {
                titleList,
                moduleName,
                requestDate,
                stateId
            },
            {
                headers: {
                    Authorization: `Bearer ${tokenId}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                }
            }
        );

        const resultFromApi1 = api1Response.data;
        const pdfId = resultFromApi1.documentId;

        console.log("📄 generatedPDFID:", pdfId);

        // Step 3: Handle API 1 errors
        if (resultFromApi1.status === 1001 || !pdfId) {
            return res.status(500).json({
                status: false,
                message: resultFromApi1.message || 'PDF generation failed',
                data: resultFromApi1
            });
        }

        // Step 4: Call API 2 to get base64 PDF file
        const api2Response = await axios.post(
            'http://192.168.2.57:7081/dsc/getPdfFile',
            { pdfId },
            {
                headers: {
                    Authorization: `Bearer ${tokenId}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                }
            }
        );

        const resultFromApi2 = api2Response.data;
        const inputBase64 = resultFromApi2.base64;

        if (!inputBase64) {
            return res.status(500).json({
                status: false,
                message: 'Base64 PDF data missing in API 2 response',
                data: resultFromApi2
            });
        }

        // Step 5: Save the base64 PDF to a file
        const outputDir = path.resolve('C:/tempDsc');
        const outputFileName = 'unsignedDoc.pdf';
        const outputPath = path.join(outputDir, outputFileName);

        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
        fs.writeFileSync(outputPath, Buffer.from(base64Data, 'base64'));

        console.log(`✅ PDF saved as ${outputFileName} at: ${outputPath}`);

        // Step 6: Return success response
        return res.status(200).json({
            status: true,
            message: 'PDF generated, fetched, and saved successfully',
            path: outputPath,
            data: {
                generateResponse: resultFromApi1,
                pdfFileResponse: resultFromApi2
            }
        });

    } catch (error) {
        console.error('❌ Error during API calls or file save:', {
            message: error.message,
            response: error.response?.data,
        });

        return res.status(error.response?.status || 500).json({
            status: false,
            message: 'Error occurred during PDF generation or saving',
            error: error.message,
            responseData: error.response?.data || null
        });
    }
});
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});