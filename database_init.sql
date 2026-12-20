-- MicroPlastics Data Entry System - complete schema and reference data
--
-- Run by `npm run init-db` (scripts/init-database.js) on an EMPTY database.
-- This file creates tables and fills the reference lists only. It contains no
-- user accounts, no locations and no sampling data, and it drops nothing.
--
-- State: every migration in db/ up to and including
-- 20261219_add_soil_texture_method.sql is already built in, so do
-- not run the files in db/ on a database created from this file.
-- When you add a migration, make the same change here.
--
-- Date columns that default to today use DEFAULT (curdate()), because MySQL
-- rejects the DEFAULT current_timestamp() form that production (MariaDB) has.

SET NAMES utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `ColorType_Ref`
--

CREATE TABLE `ColorType_Ref` (
  `ColorUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Color_Code` varchar(50) NOT NULL,
  `Color_Name` varchar(100) NOT NULL,
  `Color_Set` varchar(50) NOT NULL COMMENT 'Simple (MP) vs Detailed (Packaging)',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`ColorUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `ColorType_Ref` (`ColorUniqueID`, `SortOrder`, `Color_Code`, `Color_Name`, `Color_Set`, `DateEntered`) VALUES
(1, 10, 'clear', 'Clear', 'Simple', '2026-01-08 23:39:02'),
(2, 20, 'opaque_light', 'Opaque - Light', 'Simple', '2026-01-08 23:39:02'),
(3, 30, 'opaque_dark', 'Opaque - Dark', 'Simple', '2026-01-08 23:39:02'),
(4, 40, 'mixed', 'Mixed', 'Simple', '2026-01-08 23:39:02'),
(5, 50, 'black', 'Black', 'Detailed', '2026-01-08 23:39:02'),
(6, 60, 'blue', 'Blue', 'Detailed', '2026-01-08 23:39:02'),
(7, 70, 'green', 'Green', 'Detailed', '2026-01-08 23:39:02'),
(8, 80, 'pink', 'Pink', 'Detailed', '2026-01-08 23:39:02'),
(9, 90, 'purple', 'Purple', 'Detailed', '2026-01-08 23:39:02'),
(10, 100, 'red', 'Red', 'Detailed', '2026-01-08 23:39:02'),
(11, 110, 'white', 'White', 'Detailed', '2026-01-08 23:39:02'),
(12, 120, 'yellow', 'Yellow', 'Detailed', '2026-01-08 23:39:02'),
(13, 900, 'other_mixed', 'Other or mixed colors', 'Detailed', '2026-01-08 23:39:02');

-- --------------------------------------------------------

--
-- Table structure for table `Country_Ref`
--

CREATE TABLE `Country_Ref` (
  `CountryUniqueID` int(11) NOT NULL,
  `ISOAlpha2` char(2) DEFAULT NULL,
  `Country` varchar(100) NOT NULL,
  PRIMARY KEY (`CountryUniqueID`),
  UNIQUE KEY `Unique_Country` (`Country`),
  UNIQUE KEY `Unique_Country_ISOAlpha2` (`ISOAlpha2`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Country_Ref` (`CountryUniqueID`, `ISOAlpha2`, `Country`) VALUES
(2, 'AD', 'Andorra'),
(3, 'AE', 'United Arab Emirates'),
(4, 'AF', 'Afghanistan'),
(5, 'AG', 'Antigua and Barbuda'),
(6, 'AI', 'Anguilla'),
(7, 'AL', 'Albania'),
(8, 'AM', 'Armenia'),
(9, 'AO', 'Angola'),
(10, 'AQ', 'Antarctica'),
(11, 'AR', 'Argentina'),
(12, 'AS', 'American Samoa'),
(13, 'AT', 'Austria'),
(14, 'AU', 'Australia'),
(15, 'AW', 'Aruba'),
(16, 'AX', 'Åland Islands'),
(17, 'AZ', 'Azerbaijan'),
(18, 'BA', 'Bosnia and Herzegovina'),
(19, 'BB', 'Barbados'),
(20, 'BD', 'Bangladesh'),
(21, 'BE', 'Belgium'),
(22, 'BF', 'Burkina Faso'),
(23, 'BG', 'Bulgaria'),
(24, 'BH', 'Bahrain'),
(25, 'BI', 'Burundi'),
(26, 'BJ', 'Benin'),
(27, 'BL', 'Saint Barthélemy'),
(28, 'BM', 'Bermuda'),
(29, 'BN', 'Brunei Darussalam'),
(30, 'BO', 'Bolivia (Plurinational State of)'),
(31, 'BQ', 'Bonaire, Sint Eustatius and Saba'),
(32, 'BR', 'Brazil'),
(33, 'BS', 'Bahamas'),
(34, 'BT', 'Bhutan'),
(35, 'BV', 'Bouvet Island'),
(36, 'BW', 'Botswana'),
(37, 'BY', 'Belarus'),
(38, 'BZ', 'Belize'),
(39, 'CA', 'Canada'),
(40, 'CC', 'Cocos (Keeling) Islands'),
(41, 'CD', 'Democratic Republic of the Congo'),
(42, 'CF', 'Central African Republic'),
(43, 'CG', 'Congo'),
(44, 'CH', 'Switzerland'),
(45, 'CI', 'Côte d’Ivoire'),
(46, 'CK', 'Cook Islands'),
(47, 'CL', 'Chile'),
(48, 'CM', 'Cameroon'),
(49, 'CN', 'China'),
(50, 'CO', 'Colombia'),
(51, 'CR', 'Costa Rica'),
(52, 'CU', 'Cuba'),
(53, 'CV', 'Cabo Verde'),
(54, 'CW', 'Curaçao'),
(55, 'CX', 'Christmas Island'),
(56, 'CY', 'Cyprus'),
(57, 'CZ', 'Czechia'),
(58, 'DE', 'Germany'),
(59, 'DJ', 'Djibouti'),
(60, 'DK', 'Denmark'),
(61, 'DM', 'Dominica'),
(62, 'DO', 'Dominican Republic'),
(63, 'DZ', 'Algeria'),
(64, 'EC', 'Ecuador'),
(65, 'EE', 'Estonia'),
(66, 'EG', 'Egypt'),
(67, 'EH', 'Western Sahara'),
(68, 'ER', 'Eritrea'),
(69, 'ES', 'Spain'),
(70, 'ET', 'Ethiopia'),
(71, 'FI', 'Finland'),
(72, 'FJ', 'Fiji'),
(73, 'FK', 'Falkland Islands (Malvinas)'),
(74, 'FM', 'Micronesia (Federated States of)'),
(75, 'FO', 'Faroe Islands'),
(76, 'FR', 'France'),
(77, 'GA', 'Gabon'),
(78, 'GB', 'United Kingdom of Great Britain and Northern Ireland'),
(79, 'GD', 'Grenada'),
(80, 'GE', 'Georgia'),
(81, 'GF', 'French Guiana'),
(82, 'GG', 'Guernsey'),
(83, 'GH', 'Ghana'),
(84, 'GI', 'Gibraltar'),
(85, 'GL', 'Greenland'),
(86, 'GM', 'Gambia'),
(87, 'GN', 'Guinea'),
(88, 'GP', 'Guadeloupe'),
(89, 'GQ', 'Equatorial Guinea'),
(90, 'GR', 'Greece'),
(91, 'GS', 'South Georgia and the South Sandwich Islands'),
(92, 'GT', 'Guatemala'),
(93, 'GU', 'Guam'),
(94, 'GW', 'Guinea-Bissau'),
(95, 'GY', 'Guyana'),
(96, 'HK', 'China, Hong Kong Special Administrative Region'),
(97, 'HM', 'Heard Island and McDonald Islands'),
(98, 'HN', 'Honduras'),
(99, 'HR', 'Croatia'),
(100, 'HT', 'Haiti'),
(101, 'HU', 'Hungary'),
(102, 'ID', 'Indonesia'),
(103, 'IE', 'Ireland'),
(104, 'IL', 'Israel'),
(105, 'IM', 'Isle of Man'),
(106, 'IN', 'India'),
(107, 'IO', 'British Indian Ocean Territory'),
(108, 'IQ', 'Iraq'),
(109, 'IR', 'Iran (Islamic Republic of)'),
(110, 'IS', 'Iceland'),
(111, 'IT', 'Italy'),
(112, 'JE', 'Jersey'),
(113, 'JM', 'Jamaica'),
(114, 'JO', 'Jordan'),
(115, 'JP', 'Japan'),
(116, 'KE', 'Kenya'),
(117, 'KG', 'Kyrgyzstan'),
(118, 'KH', 'Cambodia'),
(119, 'KI', 'Kiribati'),
(120, 'KM', 'Comoros'),
(121, 'KN', 'Saint Kitts and Nevis'),
(122, 'KP', 'Democratic People''s Republic of Korea'),
(123, 'KR', 'Republic of Korea'),
(124, 'KW', 'Kuwait'),
(125, 'KY', 'Cayman Islands'),
(126, 'KZ', 'Kazakhstan'),
(127, 'LA', 'Lao People''s Democratic Republic'),
(128, 'LB', 'Lebanon'),
(129, 'LC', 'Saint Lucia'),
(130, 'LI', 'Liechtenstein'),
(131, 'LK', 'Sri Lanka'),
(132, 'LR', 'Liberia'),
(133, 'LS', 'Lesotho'),
(134, 'LT', 'Lithuania'),
(135, 'LU', 'Luxembourg'),
(136, 'LV', 'Latvia'),
(137, 'LY', 'Libya'),
(138, 'MA', 'Morocco'),
(139, 'MC', 'Monaco'),
(140, 'MD', 'Republic of Moldova'),
(141, 'ME', 'Montenegro'),
(142, 'MF', 'Saint Martin (French Part)'),
(143, 'MG', 'Madagascar'),
(144, 'MH', 'Marshall Islands'),
(145, 'MK', 'North Macedonia'),
(146, 'ML', 'Mali'),
(147, 'MM', 'Myanmar'),
(148, 'MN', 'Mongolia'),
(149, 'MO', 'China, Macao Special Administrative Region'),
(150, 'MP', 'Northern Mariana Islands'),
(151, 'MQ', 'Martinique'),
(152, 'MR', 'Mauritania'),
(153, 'MS', 'Montserrat'),
(154, 'MT', 'Malta'),
(155, 'MU', 'Mauritius'),
(156, 'MV', 'Maldives'),
(157, 'MW', 'Malawi'),
(158, 'MX', 'Mexico'),
(159, 'MY', 'Malaysia'),
(160, 'MZ', 'Mozambique'),
(161, 'NA', 'Namibia'),
(162, 'NC', 'New Caledonia'),
(163, 'NE', 'Niger'),
(164, 'NF', 'Norfolk Island'),
(165, 'NG', 'Nigeria'),
(166, 'NI', 'Nicaragua'),
(167, 'NL', 'Netherlands (Kingdom of the)'),
(168, 'NO', 'Norway'),
(169, 'NP', 'Nepal'),
(170, 'NR', 'Nauru'),
(171, 'NU', 'Niue'),
(172, 'NZ', 'New Zealand'),
(173, 'OM', 'Oman'),
(174, 'PA', 'Panama'),
(175, 'PE', 'Peru'),
(176, 'PF', 'French Polynesia'),
(177, 'PG', 'Papua New Guinea'),
(178, 'PH', 'Philippines'),
(179, 'PK', 'Pakistan'),
(180, 'PL', 'Poland'),
(181, 'PM', 'Saint Pierre and Miquelon'),
(182, 'PN', 'Pitcairn'),
(183, 'PR', 'Puerto Rico'),
(184, 'PS', 'State of Palestine'),
(185, 'PT', 'Portugal'),
(186, 'PW', 'Palau'),
(187, 'PY', 'Paraguay'),
(188, 'QA', 'Qatar'),
(189, 'RE', 'Réunion'),
(190, 'RO', 'Romania'),
(191, 'RS', 'Serbia'),
(192, 'RU', 'Russian Federation'),
(193, 'RW', 'Rwanda'),
(194, 'SA', 'Saudi Arabia'),
(195, 'SB', 'Solomon Islands'),
(196, 'SC', 'Seychelles'),
(197, 'SD', 'Sudan'),
(198, 'SE', 'Sweden'),
(199, 'SG', 'Singapore'),
(200, 'SH', 'Saint Helena'),
(201, 'SI', 'Slovenia'),
(202, 'SJ', 'Svalbard and Jan Mayen Islands'),
(203, 'SK', 'Slovakia'),
(204, 'SL', 'Sierra Leone'),
(205, 'SM', 'San Marino'),
(206, 'SN', 'Senegal'),
(207, 'SO', 'Somalia'),
(208, 'SR', 'Suriname'),
(209, 'SS', 'South Sudan'),
(210, 'ST', 'Sao Tome and Principe'),
(211, 'SV', 'El Salvador'),
(212, 'SX', 'Sint Maarten (Dutch part)'),
(213, 'SY', 'Syrian Arab Republic'),
(214, 'SZ', 'Eswatini'),
(215, 'TC', 'Turks and Caicos Islands'),
(216, 'TD', 'Chad'),
(217, 'TF', 'French Southern Territories'),
(218, 'TG', 'Togo'),
(219, 'TH', 'Thailand'),
(220, 'TJ', 'Tajikistan'),
(221, 'TK', 'Tokelau'),
(222, 'TL', 'Timor-Leste'),
(223, 'TM', 'Turkmenistan'),
(224, 'TN', 'Tunisia'),
(225, 'TO', 'Tonga'),
(226, 'TR', 'Türkiye'),
(227, 'TT', 'Trinidad and Tobago'),
(228, 'TV', 'Tuvalu'),
(229, 'TW', 'Taiwan, Province of China'),
(230, 'TZ', 'United Republic of Tanzania'),
(231, 'UA', 'Ukraine'),
(232, 'UG', 'Uganda'),
(233, 'UM', 'United States Minor Outlying Islands'),
(1, 'US', 'United States of America'),
(234, 'UY', 'Uruguay'),
(235, 'UZ', 'Uzbekistan'),
(236, 'VA', 'Holy See'),
(237, 'VC', 'Saint Vincent and the Grenadines'),
(238, 'VE', 'Venezuela (Bolivarian Republic of)'),
(239, 'VG', 'British Virgin Islands'),
(240, 'VI', 'United States Virgin Islands'),
(241, 'VN', 'Viet Nam'),
(242, 'VU', 'Vanuatu'),
(243, 'WF', 'Wallis and Futuna Islands'),
(244, 'WS', 'Samoa'),
(245, 'YE', 'Yemen'),
(246, 'YT', 'Mayotte'),
(247, 'ZA', 'South Africa'),
(248, 'ZM', 'Zambia'),
(249, 'ZW', 'Zimbabwe');

-- --------------------------------------------------------

--
-- Table structure for table `DataSourceTypeReference`
--

CREATE TABLE `DataSourceTypeReference` (
  `source_type_id` int(11) NOT NULL COMMENT 'Data-source type ID (1-4 Published, 5-8 Unpublished)',
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `source_type_name` varchar(100) NOT NULL COMMENT 'Data-source type shown on the form',
  `publication_status` varchar(20) NOT NULL COMMENT 'Published (types 1-4) or Unpublished (types 5-8)',
  `description` varchar(255) NOT NULL COMMENT 'What the type covers',
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  PRIMARY KEY (`source_type_id`),
  CONSTRAINT `chk_source_type_publication_status` CHECK (`publication_status` in ('Published','Unpublished'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `DataSourceTypeReference` (`source_type_id`, `SortOrder`, `source_type_name`, `publication_status`, `description`, `DateEntered`) VALUES
(1, 10, 'Journal Article', 'Published', 'Peer-reviewed journal articles', '2026-11-07'),
(2, 20, 'Book or Conference Publication', 'Published', 'Books, book chapters, conference papers, and proceedings', '2026-11-07'),
(3, 30, 'Government or Technical Report', 'Published', 'Published government, agency, and industry reports', '2026-11-07'),
(4, 40, 'Public Database or Data Repository', 'Published', 'Publicly accessible datasets and data repositories', '2026-11-07'),
(5, 50, 'Research or Laboratory Data', 'Unpublished', 'University research projects, laboratory experiments, and researcher-led field sampling', '2026-11-07'),
(6, 60, 'Government or Industry Data', 'Unpublished', 'Unpublished data from government agencies, utilities, and industry partners', '2026-11-07'),
(7, 70, 'Community-Collected Data', 'Unpublished', 'Data collected collaboratively with community organizations, NGOs, watershed groups, and local partners', '2026-11-07'),
(8, 80, 'Citizen Science or Personal Collection Data', 'Unpublished', 'Data collected by individual citizens, volunteers, students, or citizen-science participants', '2026-11-07');

-- --------------------------------------------------------

--
-- Table structure for table `Form_Ref`
--

CREATE TABLE `Form_Ref` (
  `FormUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Form_Name` varchar(100) NOT NULL,
  `AppliesTo_MP_Shape` tinyint(1) DEFAULT NULL,
  `AppliesTo_Texture` tinyint(1) DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`FormUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Form_Ref` (`FormUniqueID`, `SortOrder`, `Form_Name`, `AppliesTo_MP_Shape`, `AppliesTo_Texture`, `DateEntered`) VALUES
(1, 10, 'Fiber', 1, 0, '2026-05-18 12:47:00'),
(2, 20, 'Pellet', 1, 0, '2026-05-18 12:47:00'),
(3, 30, 'Fragment', 1, 0, '2026-05-18 12:47:00'),
(4, 40, 'Film', 0, 1, '2026-05-18 12:47:00'),
(5, 50, 'Foam', 0, 1, '2026-05-18 12:47:00'),
(6, 60, 'HardPlastic', 0, 1, '2026-05-18 12:47:00'),
(7, 70, 'Fabric', 0, 1, '2026-05-18 12:47:00'),
(8, 900, 'Other_Mixed', 1, 1, '2026-05-18 12:41:26');

-- --------------------------------------------------------

--
-- Table structure for table `LocType_Env-Indoor_Ref`
--

CREATE TABLE `LocType_Env-Indoor_Ref` (
  `LocTypeUniqueID` int(11) NOT NULL,
  `LocType_Desc` text NOT NULL COMMENT 'Use this and other TBD fields in this table to drive location drop-down menus',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  UNIQUE KEY `SourceUniqueID` (`LocTypeUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `LocType_Env-Indoor_Ref` (`LocTypeUniqueID`, `LocType_Desc`, `DateEntered`) VALUES
(1, 'Environmental (Outdoors)', '2025-05-19 13:19:28'),
(2, 'Indoors', '2025-05-19 13:19:42');

-- --------------------------------------------------------

--
-- Table structure for table `MediaType_WithinLitterWaterSoil_Ref`
--

CREATE TABLE `MediaType_WithinLitterWaterSoil_Ref` (
  `MediaTypeUniqueID` int(11) NOT NULL COMMENT 'Identifier to be inserted into SamplingEvent table upon selection of MediaType from dropdown',
  `MediaTypeOverall` text NOT NULL COMMENT 'Display in drop-down for selection of media type (In Water, In Soil/Sediment, On Soil, Mixed Media)',
  `MediaTypeDetail` text NOT NULL COMMENT 'Describe in greater detail, to be displayed to help in selection',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  UNIQUE KEY `MediaTypeUniqueID` (`MediaTypeUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `MediaType_WithinLitterWaterSoil_Ref` (`MediaTypeUniqueID`, `MediaTypeOverall`, `MediaTypeDetail`, `DateEntered`) VALUES
(1, 'In Water', 'In a river or lake environment, or indoors from a water treatment process or faucet', '2025-05-19 14:47:57'),
(2, 'In Soil/Sediment', 'Environmentally embedded or buried in a soil sample, or indoors in sediments from treatment processes', '2025-05-19 14:53:54'),
(3, 'On Soil', 'Loose on the ground, either environmentally or indoors', '2025-05-19 14:53:54'),
(4, 'Mixed Media', 'A composite sample from multiple sources, or difficult to categorize source', '2025-05-19 14:53:54');

-- --------------------------------------------------------

--
-- Table structure for table `Methods_Ref`
--

CREATE TABLE `Methods_Ref` (
  `MethodsUniqueID` int(11) NOT NULL,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `MethodType` text NOT NULL,
  `AppliesTo_MP` tinyint(1) DEFAULT NULL,
  `AppliesTo_Debris` tinyint(1) DEFAULT NULL,
  `AppliesTo_SoilType` tinyint(1) DEFAULT NULL,
  `Method_Code` tinytext NOT NULL,
  `Method_Label` text NOT NULL,
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  PRIMARY KEY (`MethodsUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Methods_Ref` (`MethodsUniqueID`, `SortOrder`, `MethodType`, `AppliesTo_MP`, `AppliesTo_Debris`, `AppliesTo_SoilType`, `Method_Code`, `Method_Label`, `DateEntered`) VALUES
(1, 10, 'Polymer', NULL, 1, NULL, 'Recycle_Code', 'Recycle Code Numbers 1-7', '2026-05-18'),
(2, 20, 'Polymer', 1, 1, NULL, 'Raman', 'Raman Spectroscopy', '2026-05-18'),
(3, 30, 'Polymer', 1, 1, NULL, 'IR', 'Infrared Spectroscopy', '2026-05-18'),
(4, 40, 'Polymer', 1, 1, NULL, 'FTIR', 'Fourier Transform Infrared Spectroscopy', '2026-05-18'),
(5, 50, 'Polymer', 1, 1, NULL, 'O-PTIR', 'Optical Photothermal Infrared Spectroscopy', '2026-05-18'),
(6, 900, 'Polymer', 1, 1, NULL, 'Other_PolyType', 'Other polymer identification method', '2026-05-18'),
(8, 80, 'Count', 1, 1, NULL, 'Magnified_Count', 'Count using magnification or microscope', '2026-05-18'),
(9, 90, 'Count', 1, 1, NULL, 'Unmagnified_Count', 'Count without using magnification', '2026-05-18'),
(10, 900, 'Count', 1, 1, NULL, 'Other_Count', 'Other quantification method', '2026-05-18'),
(11, 110, 'SoilTexture', NULL, NULL, 1, 'By_Feel', 'Soil texture by feel', '2026-05-18'),
(12, 120, 'SoilTexture', NULL, NULL, 1, 'Jar_Test', 'Soil texture by jar test', '2026-05-18'),
(13, 130, 'Percent', 1, 1, NULL, 'By_mass', 'Percent calculation based on dry mass', '2026-05-18'),
(14, 140, 'Percent', 1, 1, NULL, 'By_Count', 'Percent calculation based on item count', '2026-05-18');

-- --------------------------------------------------------

--
-- Table structure for table `Opacity_Ref`
--

CREATE TABLE `Opacity_Ref` (
  `OpacityUniqueID` int(11) NOT NULL,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Opacity_Code` text NOT NULL,
  `Opacity_Label` text NOT NULL,
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  PRIMARY KEY (`OpacityUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Opacity_Ref` (`OpacityUniqueID`, `SortOrder`, `Opacity_Code`, `Opacity_Label`, `DateEntered`) VALUES
(1, 10, 'Transparent_Clear', 'Transparent or clear', '2026-05-18'),
(2, 20, 'Translucent_Cloudy', 'Translucent or cloudy', '2026-05-18'),
(3, 30, 'Opaque_Dark', 'Opaque or dark', '2026-05-18'),
(4, 900, 'Other_Mixed', 'Other or mixed opacities', '2026-05-18');

-- --------------------------------------------------------

--
-- Table structure for table `OrganizationType_Ref`
--

CREATE TABLE `OrganizationType_Ref` (
  `OrganizationTypeUniqueID` int(11) NOT NULL,
  `OrganizationType` varchar(150) NOT NULL,
  PRIMARY KEY (`OrganizationTypeUniqueID`),
  UNIQUE KEY `Unique_OrganizationType` (`OrganizationType`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `OrganizationType_Ref` (`OrganizationTypeUniqueID`, `OrganizationType`) VALUES
(1, 'Academic K–12 Education'),
(2, 'Academic Higher Education'),
(3, 'Research Institute / Independent Research Organization'),
(4, 'Industry / Private Sector Consulting / Professional Services'),
(5, 'Utility / Infrastructure Organization'),
(6, 'Government (Federal, State, Local, Tribal)'),
(7, 'Nonprofit Organization / NGO'),
(8, 'Professional Association / Society'),
(9, 'Foundation / Philanthropic Organization'),
(10, 'Community Organization'),
(11, 'International Organization'),
(12, 'Other (please specify)');

-- --------------------------------------------------------

--
-- Table structure for table `PolymerType_Ref`
--

CREATE TABLE `PolymerType_Ref` (
  `PolymerUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Polymer_Code` varchar(50) NOT NULL COMMENT '简写代码，如 PETE',
  `Polymer_AltCodes` varchar(100) DEFAULT NULL COMMENT 'Alternate abbreviations from the PI list (e.g. PETE, PE-HD, PUR, MULTI); display/search only, never a form field name',
  `Polymer_FullName` varchar(255) NOT NULL COMMENT '全称',
  `RecycleCode` int(11) DEFAULT NULL COMMENT '回收标识码 (1-7)',
  `Category` varchar(50) DEFAULT 'Synthetic' COMMENT '分类 (Synthetic, Rubber, etc.)',
  `CommonApplications` varchar(255) DEFAULT NULL COMMENT 'Common applications or sources (PI list)',
  `ClassificationNotes` varchar(500) DEFAULT NULL COMMENT 'Classification notes / when to use this option (PI list)',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`PolymerUniqueID`),
  UNIQUE KEY `Unique_Polymer_Code` (`Polymer_Code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `PolymerType_Ref` (`PolymerUniqueID`, `SortOrder`, `Polymer_Code`, `Polymer_AltCodes`, `Polymer_FullName`, `RecycleCode`, `Category`, `CommonApplications`, `ClassificationNotes`, `DateEntered`) VALUES
(1, 10, 'PET', 'PETE', 'Polyethylene terephthalate', 1, 'Plastic polymer', 'Beverage bottles, food packaging, synthetic textiles', 'Common thermoplastic polyester', '2026-01-08 23:39:02'),
(2, 20, 'HDPE', 'PE-HD', 'High-density polyethylene', 2, 'Plastic polymer', 'Milk jugs, detergent bottles, pipes', 'High-density polyethylene', '2026-01-08 23:39:02'),
(3, 30, 'PVC', NULL, 'Polyvinyl chloride', 3, 'Plastic polymer', 'Water pipes, flooring, cable insulation', 'Chlorine-containing thermoplastic', '2026-01-08 23:39:02'),
(4, 40, 'LDPE', 'PE-LD', 'Low-density polyethylene', 4, 'Plastic polymer', 'Plastic bags, films, flexible packaging', 'Low-density polyethylene', '2026-01-08 23:39:02'),
(5, 50, 'PP', NULL, 'Polypropylene', 5, 'Plastic polymer', 'Food containers, bottle caps, textiles', 'Polyolefin', '2026-01-08 23:39:02'),
(6, 60, 'PS', NULL, 'Polystyrene', 6, 'Plastic polymer', 'Disposable cups, rigid packaging, foam products', 'Includes expanded polystyrene (EPS)', '2026-01-08 23:39:02'),
(7, 110, 'PA', NULL, 'Polyamide (nylon)', NULL, 'Plastic polymer', 'Textiles, fishing nets, ropes', 'Includes multiple nylon types', '2026-01-08 23:39:02'),
(8, 130, 'PC', NULL, 'Polycarbonate', NULL, 'Plastic polymer', 'Electronics, protective glazing, reusable products', 'Engineering thermoplastic', '2026-01-08 23:39:02'),
(10, 70, 'ABS', NULL, 'Acrylonitrile butadiene styrene', NULL, 'Plastic polymer', 'Electronics, automotive parts, toys', 'Engineering thermoplastic', '2026-01-08 23:39:02'),
(11, 90, 'EVA', NULL, 'Ethylene-vinyl acetate', NULL, 'Plastic polymer', 'Footwear, foam products, flexible films', 'Ethylene copolymer', '2026-01-08 23:39:02'),
(14, 150, 'PMMA', NULL, 'Polymethyl methacrylate', NULL, 'Plastic polymer', 'Acrylic panels, lenses, signs', 'Acrylic thermoplastic', '2026-01-08 23:39:02'),
(17, 100, 'PAN', NULL, 'Polyacrylonitrile', NULL, 'Plastic polymer', 'Acrylic fibers, industrial materials', 'Synthetic polymer and carbon-fiber precursor', '2026-01-08 23:39:02'),
(18, 230, 'RUBBER', NULL, 'Rubber', NULL, 'Rubber material', 'Rubber products, vehicle components, industrial materials', 'May include natural or synthetic rubber', '2026-01-08 23:39:02'),
(19, 220, 'BITUMEN', NULL, 'Bituminous Material / Bitumen', NULL, 'Bituminous material', 'Asphalt roads, roofing materials, pavement wear', 'Complex hydrocarbon-based material; not a conventional plastic polymer', '2026-01-08 23:39:02'),
(20, 200, 'OTHER', NULL, 'Other Polymer', NULL, 'Polymer classification — other', 'Identified polymers not listed in the reference table', 'Use when a specific polymer is identified but absent from the reference list', '2026-01-08 23:39:02'),
(21, 80, 'CA', NULL, 'Cellulose acetate', NULL, 'Plastic polymer', 'Cigarette filters, films, textile fibers', 'Cellulose-derived polymer', '2026-11-07 11:26:35'),
(22, 120, 'PBT', NULL, 'Polybutylene terephthalate', NULL, 'Plastic polymer', 'Electrical components, automotive parts', 'Engineering polyester', '2026-11-07 11:26:35'),
(23, 140, 'PE', NULL, 'Polyethylene (general category)', NULL, 'Plastic polymer', 'Packaging, containers, films, pipes', 'Use when the specific PE density grade is not reported', '2026-11-07 11:26:35'),
(24, 160, 'PTFE', NULL, 'Polytetrafluoroethylene', NULL, 'Plastic polymer', 'Nonstick coatings, seals, industrial components', 'Fluoropolymer', '2026-11-07 11:26:35'),
(25, 170, 'PU', 'PUR', 'Polyurethane', NULL, 'Plastic polymer', 'Foams, coatings, insulation, synthetic leather', 'Can be flexible or rigid', '2026-11-07 11:26:35'),
(26, 180, 'SAN', NULL, 'Styrene-acrylonitrile', NULL, 'Plastic polymer', 'Household products, containers, appliances', 'Styrene copolymer', '2026-11-07 11:26:35'),
(27, 190, 'MIX', 'MULTI', 'Mixed Polymer', NULL, 'Polymer classification — mixed', 'Multilayer packaging, composite plastics, particles containing multiple polymers', 'Use when multiple polymer types are confirmed within a particle or composite material', '2026-11-07 11:26:35'),
(28, 210, 'UNKNOWN', NULL, 'Unknown Polymer', NULL, 'Polymer classification — unknown', 'Particles whose polymer identity cannot be determined', 'Other examination methods as plastics; Use when identification is inconclusive or unavailable', '2026-11-07 11:26:35'),
(29, 240, 'RTB', NULL, 'Rubber/Tire/Bituminous (combined category)', NULL, 'Mixed road-related material', 'Road runoff, roadway dust, traffic-related particles', 'Use when the source dataset groups these materials together or they cannot be reliably distinguished', '2026-11-07 11:26:35'),
(30, 250, 'OSM', NULL, 'Other Synthetic Materials', NULL, 'Other synthetic material', 'Synthetic fibers, coatings, resins, adhesives, and manufactured materials not classified above', 'Use for identified synthetic materials that do not fit the listed polymer or rubber categories; record the specific material when known', '2026-11-07 11:26:35');

-- --------------------------------------------------------

--
-- Table structure for table `Purpose_Ref`
--

CREATE TABLE `Purpose_Ref` (
  `PurposeUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Purpose_Code` varchar(50) NOT NULL,
  `Purpose_Name` varchar(255) NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  `Purpose_Desc` text DEFAULT NULL,
  PRIMARY KEY (`PurposeUniqueID`),
  UNIQUE KEY `Unique_Purpose_Name` (`Purpose_Name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Purpose_Ref` (`PurposeUniqueID`, `SortOrder`, `Purpose_Code`, `Purpose_Name`, `DateEntered`, `Purpose_Desc`) VALUES
(1, 10, 'single_use', 'Products for consuming Food/Beverages one time', '2026-01-08 23:39:03', 'Containers, cups, plates, straws, utensils, lids, drinks'),
(2, 20, 'multi_use', 'Products for consuming or storing Food/Beverages multiple times', '2026-01-08 23:39:03', 'Containers intended for repeated use'),
(3, 30, 'consumer_product', 'Other durable goods for longer term use', '2026-01-08 23:39:03', 'Toys, shoes, construction and landscape materials'),
(4, 40, 'bag_container', 'Bag for carrying or containing items', '2026-01-08 23:39:03', 'Plastic bags'),
(5, 50, 'packing', 'Packing or wrapping materials', '2026-01-08 23:39:03', 'Package wrap, tape, box, cushioning, peanuts'),
(6, 900, 'other_purpose', 'Other', '2026-01-08 23:39:03', 'Other purposes'),
(7, 990, 'unknown_purpose', 'Unknown purpose', '2026-01-08 23:39:03', 'Unknown purpose');

-- --------------------------------------------------------

--
-- Table structure for table `SizeClass_Ref`
--

CREATE TABLE `SizeClass_Ref` (
  `SizeUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Size_Code` varchar(50) NOT NULL,
  `Size_Label` varchar(50) NOT NULL COMMENT '显示标签，如 < 1 μm',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`SizeUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `SizeClass_Ref` (`SizeUniqueID`, `SortOrder`, `Size_Code`, `Size_Label`, `DateEntered`) VALUES
(1, 10, 'lt_1um', '< 1 μm', '2026-01-08 23:39:02'),
(2, 20, '1_20um', '1 - 20 μm', '2026-01-08 23:39:02'),
(3, 30, '20_100um', '20 - 100 μm', '2026-01-08 23:39:02'),
(4, 40, '100um_1mm', '100 μm - 1 mm', '2026-01-08 23:39:02'),
(5, 50, '1_5mm', '1 - 5 mm', '2026-01-08 23:39:02');

-- --------------------------------------------------------

--
-- Table structure for table `SoilTexture_Ref`
--

CREATE TABLE `SoilTexture_Ref` (
  `SoilTextureUniqueID` int(11) NOT NULL,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `SoilTexture_Code` tinytext NOT NULL,
  `SoilTexture_Definition` text NOT NULL,
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  PRIMARY KEY (`SoilTextureUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `SoilTexture_Ref` (`SoilTextureUniqueID`, `SortOrder`, `SoilTexture_Code`, `SoilTexture_Definition`, `DateEntered`) VALUES
(1, 10, 'Sand', '> 85% sand and 0% clay and < 15% silt', '2026-05-18'),
(2, 20, 'Loamy sand', '> 70% sand and < 10% clay and < 30% silt', '2026-05-18'),
(3, 30, 'Sandy loam', '> 45% sand and < 20% clay and < 50% silt', '2026-05-18'),
(4, 40, 'Sandy clay loam', '> 45% sand and < 35% clay and < 28% silt', '2026-05-18'),
(5, 50, 'Sandy clay', '> 45% sand and < 55% clay and < 20% silt', '2026-05-18'),
(6, 60, 'Loam', 'From 25-52% sand and < 28% clay and from 28-50% silt', '2026-05-18'),
(7, 70, 'Clay loam', 'From 20-45% sand and from 28-40% clay and from 15-52% silt', '2026-05-18'),
(8, 80, 'Clay', '< 45% sand and > 55% clay and < 40% silt', '2026-05-18'),
(9, 90, 'Silty clay', '< 20% sand and > 40% clay and from 40-60% silt', '2026-05-18'),
(10, 100, 'Silty clay loam', '< 20% sand and from 28-40% clay and from 40-72% silt', '2026-05-18'),
(11, 110, 'Silt loam', '< 50% sand and < 28% clay and > 50% silt', '2026-05-18'),
(12, 120, 'Silt', '< 20% sand and < 5% clay and > 80% silt', '2026-05-18');

-- --------------------------------------------------------

--
-- Table structure for table `State_Ref`
--

CREATE TABLE `State_Ref` (
  `StateUniqueID` int(11) NOT NULL,
  `State` varchar(50) NOT NULL,
  `Country_Num` int(11) NOT NULL,
  PRIMARY KEY (`StateUniqueID`),
  UNIQUE KEY `Unique_State_Country` (`Country_Num`,`State`),
  CONSTRAINT `FK_State_Country` FOREIGN KEY (`Country_Num`) REFERENCES `Country_Ref` (`CountryUniqueID`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `State_Ref` (`StateUniqueID`, `State`, `Country_Num`) VALUES
(1, 'Alabama', 1),
(2, 'Alaska', 1),
(3, 'Arizona', 1),
(4, 'Arkansas', 1),
(5, 'California', 1),
(6, 'Colorado', 1),
(7, 'Connecticut', 1),
(8, 'Delaware', 1),
(9, 'District of Columbia', 1),
(10, 'Florida', 1),
(11, 'Georgia', 1),
(12, 'Hawaii', 1),
(13, 'Idaho', 1),
(14, 'Illinois', 1),
(15, 'Indiana', 1),
(16, 'Iowa', 1),
(17, 'Kansas', 1),
(18, 'Kentucky', 1),
(19, 'Louisiana', 1),
(20, 'Maine', 1),
(21, 'Maryland', 1),
(22, 'Massachusetts', 1),
(23, 'Michigan', 1),
(24, 'Minnesota', 1),
(25, 'Mississippi', 1),
(26, 'Missouri', 1),
(27, 'Montana', 1),
(28, 'Nebraska', 1),
(29, 'Nevada', 1),
(30, 'New Hampshire', 1),
(31, 'New Jersey', 1),
(32, 'New Mexico', 1),
(33, 'New York', 1),
(34, 'North Carolina', 1),
(35, 'North Dakota', 1),
(36, 'Ohio', 1),
(37, 'Oklahoma', 1),
(38, 'Oregon', 1),
(39, 'Pennsylvania', 1),
(40, 'Rhode Island', 1),
(41, 'South Carolina', 1),
(42, 'South Dakota', 1),
(43, 'Tennessee', 1),
(44, 'Texas', 1),
(45, 'Utah', 1),
(46, 'Vermont', 1),
(47, 'Virginia', 1),
(48, 'Washington', 1),
(49, 'West Virginia', 1),
(50, 'Wisconsin', 1),
(51, 'Wyoming', 1);

-- --------------------------------------------------------

--
-- Table structure for table `Units_Ref`
--

CREATE TABLE `Units_Ref` (
  `UnitsUniqueID` int(11) NOT NULL,
  `SortOrder` int(11) NOT NULL DEFAULT 0 COMMENT 'Display order in form lists (ascending); catch-alls 900 (Other) / 990 (Unknown)',
  `Units_Type` text NOT NULL,
  `Units_Code` text NOT NULL,
  `Units_Desc` text NOT NULL,
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  PRIMARY KEY (`UnitsUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Units_Ref` (`UnitsUniqueID`, `SortOrder`, `Units_Type`, `Units_Code`, `Units_Desc`, `DateEntered`) VALUES
(1, 10, 'Sample_Quantity', 'L', 'Liters', '2026-05-18'),
(2, 20, 'Sample_Quantity', 'g', 'Grams', '2026-05-18'),
(3, 30, 'Sample_Quantity', 'km2', 'Square Kilometers', '2026-05-18');

-- --------------------------------------------------------

--
-- Table structure for table `WaterEnvType_Ref`
--

CREATE TABLE `WaterEnvType_Ref` (
  `WaterEnv_UniqueID` int(11) NOT NULL,
  `WaterEnv_Name` mediumtext NOT NULL COMMENT 'Populate dropdown with: Ocean/Sea, Great Lake, Inland Lake (>=5ac), Pond (<5ac; <30% vegetated), River (>=15m bankfull width), Stream (<15m bankfull width), Wetland (>=30% vegetated)',
  `WaterEnv_Desc` mediumtext NOT NULL COMMENT 'Explain definition (see user manual)',
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  UNIQUE KEY `WaterEnv_UniqueID` (`WaterEnv_UniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `WaterEnvType_Ref` (`WaterEnv_UniqueID`, `WaterEnv_Name`, `WaterEnv_Desc`, `DateEntered`) VALUES
(1, 'Stream', 'Size <15m bankfull channel width, also called a creek or ditch', '2025-05-19'),
(2, 'River', 'Size >= 15m bankfull channel width', '2025-05-19'),
(3, 'Inland Lake', 'Size >=5 acres (or 2 hectares) open water, excepting the Great Lakes', '2025-05-19'),
(4, 'Pond', 'Size less than 5 acres (or 2 hectares) open water (<30% emergent vegetation)', '2025-05-19'),
(5, 'Wetland', 'Greater than 30% vegetated aquatic habitat (see pond or inland lake if less vegetated than 30%)', '2025-05-19'),
(6, 'Great Lake', 'One of the named Great Lakes (in North America: Superior, Michigan, Huron, Erie, Ontario)', '2025-05-19');

-- --------------------------------------------------------

--
-- Table structure for table `Wavelength_Ref`
--

CREATE TABLE `Wavelength_Ref` (
  `Wavelength_UniqueID` int(11) NOT NULL,
  `WavelengthRange` mediumtext NOT NULL,
  `DateEntered` date DEFAULT (curdate()),
  PRIMARY KEY (`Wavelength_UniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `Wavelength_Ref` (`Wavelength_UniqueID`, `WavelengthRange`, `DateEntered`) VALUES
(1, '0 - 499 nm', '2025-05-21'),
(2, '500 - 599 nm', '2025-05-21'),
(3, '600 - 699 nm', '2025-05-21'),
(4, '700 - 799 nm', '2025-05-21'),
(5, '800 nm and greater', '2025-05-21');

-- --------------------------------------------------------

--
-- Table structure for table `WeatherType_Ref`
--

CREATE TABLE `WeatherType_Ref` (
  `WeatherUniqueID` int(11) NOT NULL,
  `WeatherType` mediumtext NOT NULL,
  `WeatherDescription` mediumtext NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  UNIQUE KEY `WeatherUniqueID` (`WeatherUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `WeatherType_Ref` (`WeatherUniqueID`, `WeatherType`, `WeatherDescription`, `DateEntered`) VALUES
(1, 'Sunny', 'Less than 50% cloud cover', '2025-05-19 16:25:52'),
(2, 'Cloudy', '50% cloud cover or more', '2025-05-19 16:25:52'),
(3, 'Raining', 'Precipitation currently falling (see also precedent inches of rainfall)', '2025-05-19 16:25:52');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `User_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `first_name` varchar(50) DEFAULT NULL,
  `last_name` varchar(50) DEFAULT NULL,
  `organization` varchar(100) DEFAULT NULL,
  `OrganizationType_Num` int(11) DEFAULT NULL,
  `OrganizationTypeOther` varchar(255) DEFAULT NULL,
  `job_title` varchar(100) DEFAULT NULL,
  `Country_Num` int(11) DEFAULT NULL,
  `State_Num` int(11) DEFAULT NULL,
  `role` enum('admin','researcher','user') DEFAULT 'user',
  `is_active` tinyint(1) DEFAULT 1,
  `email_verified` tinyint(1) DEFAULT 0,
  `password_reset_token` varchar(255) DEFAULT NULL,
  `password_reset_expires` datetime DEFAULT NULL,
  `last_login` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`User_UniqueID`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_username` (`username`),
  KEY `idx_email` (`email`),
  KEY `idx_active` (`is_active`),
  KEY `FK_User_OrganizationType` (`OrganizationType_Num`),
  KEY `FK_User_Country` (`Country_Num`),
  KEY `FK_User_State` (`State_Num`),
  CONSTRAINT `FK_User_Country` FOREIGN KEY (`Country_Num`) REFERENCES `Country_Ref` (`CountryUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_User_OrganizationType` FOREIGN KEY (`OrganizationType_Num`) REFERENCES `OrganizationType_Ref` (`OrganizationTypeUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_User_State` FOREIGN KEY (`State_Num`) REFERENCES `State_Ref` (`StateUniqueID`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `password_reset_tokens`
--

CREATE TABLE `password_reset_tokens` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `email` varchar(100) NOT NULL,
  `token` varchar(64) NOT NULL,
  `expires_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `used` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `token` (`token`),
  KEY `user_id` (`user_id`),
  KEY `email` (`email`),
  KEY `expires_at` (`expires_at`),
  CONSTRAINT `FK_ResetToken_User` FOREIGN KEY (`user_id`) REFERENCES `users` (`User_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `account_recovery_cooldowns`
--

CREATE TABLE `account_recovery_cooldowns` (
  `scope` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `key_hash` binary(32) NOT NULL,
  `window_started_at` datetime(6) NOT NULL,
  `attempt_count` smallint(5) unsigned NOT NULL DEFAULT 0,
  `blocked_until` datetime(6) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL DEFAULT current_timestamp(6) ON UPDATE current_timestamp(6),
  PRIMARY KEY (`scope`,`key_hash`),
  KEY `updated_at` (`updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `account_recovery_outbox`
--

CREATE TABLE `account_recovery_outbox` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `event_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `user_id` int(11) NOT NULL,
  `reset_token_id` int(11) NOT NULL,
  `payload_ciphertext` mediumtext DEFAULT NULL,
  `status` varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'pending',
  `attempt_count` smallint(5) unsigned NOT NULL DEFAULT 0,
  `next_attempt_at` datetime(6) NOT NULL DEFAULT current_timestamp(6),
  `claim_token` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `lease_until` datetime(6) DEFAULT NULL,
  `last_error_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT current_timestamp(6),
  `updated_at` datetime(6) NOT NULL DEFAULT current_timestamp(6) ON UPDATE current_timestamp(6),
  `sent_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `event_id` (`event_id`),
  UNIQUE KEY `claim_token` (`claim_token`),
  KEY `ready_jobs` (`status`,`next_attempt_at`,`lease_until`,`id`),
  KEY `user_id` (`user_id`),
  KEY `reset_token_id` (`reset_token_id`),
  CONSTRAINT `FK_RecoveryOutbox_ResetToken` FOREIGN KEY (`reset_token_id`) REFERENCES `password_reset_tokens` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `contact_submissions`
--

CREATE TABLE `contact_submissions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_name` varchar(100) NOT NULL,
  `user_email` varchar(255) NOT NULL,
  `user_organization` varchar(200) DEFAULT NULL,
  `question_category` varchar(50) NOT NULL,
  `user_question` text NOT NULL,
  `subscribe_updates` enum('yes','no') DEFAULT 'no',
  `submission_date` datetime NOT NULL DEFAULT current_timestamp(),
  `ip_address` varchar(45) DEFAULT NULL,
  `status` enum('new','in_progress','resolved','closed') DEFAULT 'new',
  `admin_notes` text DEFAULT NULL,
  `resolved_date` datetime DEFAULT NULL,
  `resolved_by` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_submission_date` (`submission_date`),
  KEY `idx_status` (`status`),
  KEY `idx_category` (`question_category`),
  KEY `idx_email` (`user_email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `Location`
--

CREATE TABLE `Location` (
  `Loc_UniqueID` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Automatically generated unique location identifier to enter into SamplingEvent table based on drop-down menu selection',
  `UserLocID_txt` mediumtext DEFAULT NULL COMMENT 'User-defined short text and numbers to ID location, to be displayed in drop-down menu for location selection',
  `LocationName` varchar(255) NOT NULL COMMENT 'Short user-defined name to ID location, to be displayed in drop-down menu for location selection',
  `Location_Desc` mediumtext NOT NULL COMMENT 'Longer user-defined location description, to be displayed in drop-down menu for location selection',
  `Env_Indoor_SelectID` int(11) DEFAULT NULL,
  `Lat_DecimalDegree` decimal(10,6) DEFAULT NULL,
  `Long_DecimalDegree` decimal(10,6) DEFAULT NULL,
  `Area_acres` decimal(10,0) DEFAULT NULL,
  `StreetAddress` mediumtext DEFAULT NULL COMMENT 'Enter street address-city-state-country-zip only if Lat/Long is not identified',
  `City` mediumtext DEFAULT NULL,
  `State` mediumtext DEFAULT NULL,
  `Country` mediumtext DEFAULT NULL,
  `ZipCode` int(11) DEFAULT NULL COMMENT 'Allow zipcode only for confidential data; not required if Lat/Long is entered',
  `LocationType_Environment` mediumtext DEFAULT NULL,
  `LocationType_Indoor` mediumtext DEFAULT NULL,
  `LandUseCover` varchar(255) DEFAULT NULL COMMENT 'Land use and land cover selection',
  `DateCreated` datetime NOT NULL DEFAULT current_timestamp(),
  `UserCreated` int(11) NOT NULL COMMENT 'Automatically enter logged-in UserID who is entering this location information',
  PRIMARY KEY (`Loc_UniqueID`),
  UNIQUE KEY `UniqueLocID` (`Loc_UniqueID`),
  UNIQUE KEY `LocationName` (`LocationName`),
  KEY `FK_Location_Type` (`Env_Indoor_SelectID`),
  KEY `FK_Location_User` (`UserCreated`),
  CONSTRAINT `FK_Location_Type` FOREIGN KEY (`Env_Indoor_SelectID`) REFERENCES `LocType_Env-Indoor_Ref` (`LocTypeUniqueID`),
  CONSTRAINT `FK_Location_User` FOREIGN KEY (`UserCreated`) REFERENCES `users` (`User_UniqueID`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `DataSourceReference`
--

CREATE TABLE `DataSourceReference` (
  `data_source_id` int(11) NOT NULL COMMENT 'Unique data-source record ID (SamplingEvent.PublicationID_Num points here)',
  `source_type_id` int(11) NOT NULL COMMENT 'DataSourceTypeReference.source_type_id (1-4 Published, 5-8 Unpublished)',
  `authors_or_organization` mediumtext DEFAULT NULL COMMENT 'Authors or responsible organization',
  `publication_year` int(11) DEFAULT NULL COMMENT 'Publication year; required for types 1-4, must be NULL for types 5-8',
  `source_title` varchar(500) NOT NULL COMMENT 'Article, report, dataset or project title',
  `journal_publisher_or_repository` mediumtext DEFAULT NULL COMMENT 'Journal, publisher, agency, or repository',
  `source_identifier_or_url` varchar(500) DEFAULT NULL COMMENT 'DOI, ISBN, report number, dataset ID, or URL',
  `project_or_collection_name` varchar(255) DEFAULT NULL COMMENT 'Associated project or collection name',
  `date_accessed` date DEFAULT NULL COMMENT 'Access date: required for type 4 (Public Database or Data Repository), optional for types 5-8 (Unpublished), NULL for types 1-3',
  `citation_text` mediumtext DEFAULT NULL COMMENT 'Complete APA-style citation',
  `PubSource_Legacy` mediumtext DEFAULT NULL COMMENT 'Pre-2026-11 PubSource_Ref code of migrated rows; NULL for rows entered after the redesign',
  `EnteredBy` int(11) DEFAULT NULL COMMENT 'users.User_UniqueID of the user who entered this data source (drives the per-user reuse list)',
  `DateEntered` date NOT NULL DEFAULT (curdate()),
  PRIMARY KEY (`data_source_id`),
  KEY `FK_DataSource_SourceType` (`source_type_id`),
  KEY `FK_DataSource_EnteredBy` (`EnteredBy`),
  CONSTRAINT `FK_DataSource_EnteredBy` FOREIGN KEY (`EnteredBy`) REFERENCES `users` (`User_UniqueID`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `FK_DataSource_SourceType` FOREIGN KEY (`source_type_id`) REFERENCES `DataSourceTypeReference` (`source_type_id`),
  CONSTRAINT `chk_publication_year` CHECK (`source_type_id` in (1,2,3,4) and `publication_year` is not null or `source_type_id` in (5,6,7,8) and `publication_year` is null),
  CONSTRAINT `chk_date_accessed` CHECK (`source_type_id` = 4 and `date_accessed` is not null or `source_type_id` in (5,6,7,8) or `source_type_id` in (1,2,3) and `date_accessed` is null)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `SamplingEvent`
--

CREATE TABLE `SamplingEvent` (
  `SamplingEventUniqueID` int(11) NOT NULL COMMENT 'Location-Date UniqueID to link to all samples on this date at this location',
  `LocationID_Num` int(11) NOT NULL COMMENT 'UniqueID for each mapped location, consistent across dates for repeat measures',
  `StartYear` smallint(5) unsigned NOT NULL COMMENT 'Required collection/start year',
  `StartMonth` tinyint(3) unsigned DEFAULT NULL COMMENT 'Optional collection/start month (1-12)',
  `StartDay` tinyint(3) unsigned DEFAULT NULL COMMENT 'Optional collection/start day',
  `EndYear` smallint(5) unsigned DEFAULT NULL COMMENT 'Device-period end year; NULL for single collection events',
  `EndMonth` tinyint(3) unsigned DEFAULT NULL COMMENT 'Optional device-period end month (1-12)',
  `EndDay` tinyint(3) unsigned DEFAULT NULL COMMENT 'Optional device-period end day',
  `PublicationID_Num` int(11) DEFAULT NULL,
  `UserSamplingID` int(11) NOT NULL COMMENT 'Automatically enter logged-in UserID who is entering data',
  `AirTemp_C` decimal(12,6) DEFAULT NULL COMMENT 'Current air temperature in Celsius',
  `Weather_Current` int(11) DEFAULT NULL,
  `Weather_Precedent24` int(11) DEFAULT NULL,
  `Rainfall_cm_Precedent24` decimal(12,6) DEFAULT NULL COMMENT 'Rainfall amount in past 24 hours, in centimeters',
  `SamplerNames` mediumtext DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  `DeviceInstallationPeriod` enum('no','yes') NOT NULL DEFAULT 'no' COMMENT 'Whether sample came from a device installed for a period',
  `SampleTime` time DEFAULT NULL COMMENT 'Collection time',
  `WeatherPrecedent24` int(11) DEFAULT NULL COMMENT 'Precedent 24 hour weather pattern',
  `AdditionalNotes` mediumtext DEFAULT NULL COMMENT 'Additional notes from review page',
  UNIQUE KEY `SamplingEventUniqueID` (`SamplingEventUniqueID`),
  KEY `idx_samplingevent_location` (`LocationID_Num`),
  KEY `FK_Event_User` (`UserSamplingID`),
  KEY `FK_Event_Publication` (`PublicationID_Num`),
  KEY `FK_Event_CurrentWeather` (`Weather_Current`),
  KEY `FK_Event_PrecedentWeather` (`Weather_Precedent24`),
  KEY `FK_Event_PrecedentWeatherLegacy` (`WeatherPrecedent24`),
  KEY `idx_samplingevent_start_components` (`StartYear`,`StartMonth`,`StartDay`,`SamplingEventUniqueID`),
  KEY `idx_samplingevent_end_components` (`EndYear`,`EndMonth`,`EndDay`),
  CONSTRAINT `FK_Event_CurrentWeather` FOREIGN KEY (`Weather_Current`) REFERENCES `WeatherType_Ref` (`WeatherUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Event_Location` FOREIGN KEY (`LocationID_Num`) REFERENCES `Location` (`Loc_UniqueID`),
  CONSTRAINT `FK_Event_PrecedentWeather` FOREIGN KEY (`Weather_Precedent24`) REFERENCES `WeatherType_Ref` (`WeatherUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Event_PrecedentWeatherLegacy` FOREIGN KEY (`WeatherPrecedent24`) REFERENCES `WeatherType_Ref` (`WeatherUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Event_Publication` FOREIGN KEY (`PublicationID_Num`) REFERENCES `DataSourceReference` (`data_source_id`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Event_User` FOREIGN KEY (`UserSamplingID`) REFERENCES `users` (`User_UniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `chk_samplingevent_start_year_range` CHECK (`StartYear` between 1000 and 9999),
  CONSTRAINT `chk_samplingevent_start_month_range` CHECK (`StartMonth` is null or `StartMonth` between 1 and 12),
  CONSTRAINT `chk_samplingevent_start_day_hierarchy` CHECK (`StartDay` is null or `StartMonth` is not null),
  CONSTRAINT `chk_samplingevent_start_day_calendar` CHECK (`StartDay` is null or `StartDay` between 1 and case when `StartMonth` = 2 then case when `StartYear` MOD 400 = 0 or `StartYear` MOD 4 = 0 and `StartYear` MOD 100 <> 0 then 29 else 28 end when `StartMonth` in (4,6,9,11) then 30 else 31 end),
  CONSTRAINT `chk_samplingevent_end_year_range` CHECK (`EndYear` is null or `EndYear` between 1000 and 9999),
  CONSTRAINT `chk_samplingevent_end_month_hierarchy` CHECK (`EndMonth` is null or `EndYear` is not null),
  CONSTRAINT `chk_samplingevent_end_month_range` CHECK (`EndMonth` is null or `EndMonth` between 1 and 12),
  CONSTRAINT `chk_samplingevent_end_day_hierarchy` CHECK (`EndDay` is null or `EndYear` is not null and `EndMonth` is not null),
  CONSTRAINT `chk_samplingevent_end_day_calendar` CHECK (`EndDay` is null or `EndDay` between 1 and case when `EndMonth` = 2 then case when `EndYear` MOD 400 = 0 or `EndYear` MOD 4 = 0 and `EndYear` MOD 100 <> 0 then 29 else 28 end when `EndMonth` in (4,6,9,11) then 30 else 31 end),
  CONSTRAINT `chk_samplingevent_date_mode` CHECK (`DeviceInstallationPeriod` = 'no' and `EndYear` is null and `EndMonth` is null and `EndDay` is null or `DeviceInstallationPeriod` = 'yes' and `EndYear` is not null)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `SampleDetails`
--

CREATE TABLE `SampleDetails` (
  `SampleUniqueID` int(11) NOT NULL COMMENT 'Label THIS sample with THIS unique identifier if being sent for analysis',
  `SamplingEvent_Num` int(11) NOT NULL COMMENT 'Automatic Link to Sampling Event Location-Date',
  `MediaType_SelectID` int(11) DEFAULT NULL COMMENT 'Select from Drop-down menu selection of Water-Soil-Litter-Mixed media type (insert associated MediaTypeUniqueID)',
  `FragLargerThan5mm_Count` int(11) DEFAULT NULL COMMENT 'If analyzed, count of particles >5mm in size',
  `Micro5mmAndSmaller_Count` int(11) DEFAULT NULL COMMENT 'If analyzed, count of particles <5mm in size',
  `WaterEnvType_SelectID` int(11) DEFAULT NULL COMMENT 'Select from dropdown: Great Lake, Inland Lake (>=5ac), Pond (<5ac; <30% vegetated), River (>=15m bankfull width), Stream (<15m bankfull width), Wetland (>=30% vegetated)',
  `SoilMoisture_Percent` decimal(12,6) DEFAULT NULL COMMENT 'Estimated soil moisture percentage',
  `MediaSubType` varchar(100) DEFAULT NULL COMMENT 'Specific media subtype (water_type, sediment_type, etc.)',
  `WaterTypeOtherDescription` mediumtext DEFAULT NULL COMMENT 'Description when water type is Other',
  `SedimentTypeOtherDescription` mediumtext DEFAULT NULL COMMENT 'Description when sediment type is Other',
  `MediaAdditionalNotes` mediumtext DEFAULT NULL COMMENT 'Additional notes specific to the media type',
  `MixedMediaDescription` mediumtext DEFAULT NULL COMMENT 'Description of mixed media composition',
  `VolumeSampled` decimal(12,6) DEFAULT NULL COMMENT 'Volume sampled in liters',
  `WaterDepth` decimal(12,6) DEFAULT NULL COMMENT 'Total water depth at sample location in meters',
  `SampleWaterDepth` decimal(12,6) DEFAULT NULL COMMENT 'Water depth where sample is collected (m)',
  `FlowVelocity` decimal(12,6) DEFAULT NULL COMMENT 'Water flow velocity',
  `SuspendedSolids` decimal(12,6) DEFAULT NULL COMMENT 'Total suspended solids mg/L',
  `Conductivity` decimal(12,6) DEFAULT NULL COMMENT 'Conductivity uS/cm',
  `Turbidity` decimal(12,6) DEFAULT NULL COMMENT 'Turbidity in NTU',
  `DissolvedOxygen` decimal(12,6) DEFAULT NULL COMMENT 'Dissolved oxygen in mg/L',
  `SoilTexture` tinytext DEFAULT NULL COMMENT 'USDA Soil Texture Classification',
  `Method_SoilTexture_Num` int(11) DEFAULT NULL COMMENT 'Method used for the soil texture classification (Methods_Ref ID, MethodType SoilTexture); NULL when not given',
  `SamplingDepth` decimal(12,6) DEFAULT NULL COMMENT 'Depth of soil sample collection in meters',
  `SoilDryWeight` decimal(12,6) DEFAULT NULL COMMENT 'Soil dry weight in grams',
  `SoilOrganicMatter` decimal(12,6) DEFAULT NULL COMMENT 'Soil organic matter percentage',
  `SoilSand` decimal(12,6) DEFAULT NULL COMMENT 'Soil sand percentage',
  `SoilSilt` decimal(12,6) DEFAULT NULL COMMENT 'Soil silt percentage',
  `SoilClay` decimal(12,6) DEFAULT NULL COMMENT 'Soil clay percentage',
  `SurfaceAreaSampled` decimal(12,6) DEFAULT NULL COMMENT 'Area sampled in km2 for surface samples',
  `PermeableSurfaces` decimal(12,6) DEFAULT NULL COMMENT 'Percentage of permeable surfaces',
  `ImpermeableSurfaces` decimal(12,6) DEFAULT NULL COMMENT 'Percentage of impermeable surfaces',
  `ReplicatesCount` int(11) DEFAULT NULL COMMENT 'Number of replicates',
  `TotalSampleAmount` decimal(12,6) DEFAULT NULL COMMENT 'Unified sample amount',
  `SampleUnit_Num` int(11) DEFAULT NULL,
  `MicroplasticsSampleAmount` decimal(12,6) DEFAULT NULL COMMENT 'Sample amount for microplastics',
  `MicroplasticsSampleUnit_Num` int(11) DEFAULT NULL,
  `FragmentsSampleAmount` decimal(12,6) DEFAULT NULL COMMENT 'Sample amount for fragments',
  `FragmentsSampleUnit_Num` int(11) DEFAULT NULL,
  `PackagingSampleAmount` decimal(12,6) DEFAULT NULL COMMENT 'Sample amount for packaging',
  `PackagingSampleUnit_Num` int(11) DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  UNIQUE KEY `SampleUniqueID` (`SampleUniqueID`),
  KEY `idx_sampledetails_event` (`SamplingEvent_Num`),
  KEY `FK_Sample_Media` (`MediaType_SelectID`),
  KEY `FK_Sample_WaterEnv` (`WaterEnvType_SelectID`),
  KEY `FK_Sample_Unit` (`SampleUnit_Num`),
  KEY `FK_Sample_MicroUnit` (`MicroplasticsSampleUnit_Num`),
  KEY `FK_Sample_FragmentUnit` (`FragmentsSampleUnit_Num`),
  KEY `FK_Sample_PackagingUnit` (`PackagingSampleUnit_Num`),
  KEY `FK_Sample_SoilTextureMethod` (`Method_SoilTexture_Num`),
  CONSTRAINT `FK_Sample_Event` FOREIGN KEY (`SamplingEvent_Num`) REFERENCES `SamplingEvent` (`SamplingEventUniqueID`),
  CONSTRAINT `FK_Sample_FragmentUnit` FOREIGN KEY (`FragmentsSampleUnit_Num`) REFERENCES `Units_Ref` (`UnitsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Sample_Media` FOREIGN KEY (`MediaType_SelectID`) REFERENCES `MediaType_WithinLitterWaterSoil_Ref` (`MediaTypeUniqueID`),
  CONSTRAINT `FK_Sample_MicroUnit` FOREIGN KEY (`MicroplasticsSampleUnit_Num`) REFERENCES `Units_Ref` (`UnitsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Sample_PackagingUnit` FOREIGN KEY (`PackagingSampleUnit_Num`) REFERENCES `Units_Ref` (`UnitsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Sample_SoilTextureMethod` FOREIGN KEY (`Method_SoilTexture_Num`) REFERENCES `Methods_Ref` (`MethodsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Sample_Unit` FOREIGN KEY (`SampleUnit_Num`) REFERENCES `Units_Ref` (`UnitsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Sample_WaterEnv` FOREIGN KEY (`WaterEnvType_SelectID`) REFERENCES `WaterEnvType_Ref` (`WaterEnv_UniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `RamanDetails`
--

CREATE TABLE `RamanDetails` (
  `Raman_UniqueID` int(11) NOT NULL,
  `SampleDetails_Num` int(11) NOT NULL,
  `Wavelength` int(11) NOT NULL COMMENT 'Select from the drop-down the wavelength used to obtain this Raman spectra',
  `DateEntered` date DEFAULT (curdate()),
  KEY `FK_Raman_Sample` (`SampleDetails_Num`),
  KEY `FK_Raman_Wave` (`Wavelength`),
  CONSTRAINT `FK_Raman_Sample` FOREIGN KEY (`SampleDetails_Num`) REFERENCES `SampleDetails` (`SampleUniqueID`),
  CONSTRAINT `FK_Raman_Wave` FOREIGN KEY (`Wavelength`) REFERENCES `Wavelength_Ref` (`Wavelength_UniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `MicroplasticsInSample`
--

CREATE TABLE `MicroplasticsInSample` (
  `Micro_UniqueID` int(11) NOT NULL,
  `SampleDetails_Num` int(11) NOT NULL,
  `Micro5mmAndSmaller_Count` int(11) DEFAULT NULL,
  `Method_Count_Num` int(11) DEFAULT NULL,
  `Method_Count_Legacy` text DEFAULT NULL,
  `Method_Desc` text DEFAULT NULL COMMENT 'Describe counting method if "other"',
  `Mass_MP_Total` decimal(12,6) DEFAULT NULL,
  `Method_Polymer_Num` int(11) DEFAULT NULL,
  `Method_Polymer_Legacy` text DEFAULT NULL,
  `Method_Polymer_Other` text DEFAULT NULL,
  `PercentSize_LessThan1um` int(11) DEFAULT NULL,
  `PercentSize_1_20um` int(11) DEFAULT NULL,
  `PercentSize_20_100um` int(11) DEFAULT NULL,
  `PercentSize_100um_1mm` int(11) DEFAULT NULL,
  `PercentSize_1_5mm` int(11) DEFAULT NULL,
  `PercentForm_fiber` int(11) DEFAULT NULL,
  `PercentForm_Pellet` int(11) DEFAULT NULL,
  `PercentForm_Fragment` int(11) DEFAULT NULL,
  `PercentColor_Clear` int(11) DEFAULT NULL COMMENT 'Percentage of clear color',
  `PercentColor_OpaqueLight` int(11) DEFAULT NULL COMMENT 'Percentage of opaque light color',
  `PercentColor_OpaqueDark` int(11) DEFAULT NULL COMMENT 'Percentage of opaque dark color',
  `PercentColor_Mixed` int(11) DEFAULT NULL COMMENT 'Percentage of mixed color',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`Micro_UniqueID`),
  KEY `idx_microplastics_sample` (`SampleDetails_Num`),
  KEY `Method_Num` (`Method_Count_Num`),
  KEY `FK_Micro_PolymerMethod` (`Method_Polymer_Num`),
  CONSTRAINT `FK_Micro_CountMethod` FOREIGN KEY (`Method_Count_Num`) REFERENCES `Methods_Ref` (`MethodsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Micro_PolymerMethod` FOREIGN KEY (`Method_Polymer_Num`) REFERENCES `Methods_Ref` (`MethodsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Micro_Sample` FOREIGN KEY (`SampleDetails_Num`) REFERENCES `SampleDetails` (`SampleUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `MicroplasticsPolymerDetails`
--

CREATE TABLE `MicroplasticsPolymerDetails` (
  `MicroPolymerUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `MicroInSample_Num` int(11) NOT NULL,
  `PolymerID_Num` int(11) DEFAULT NULL COMMENT '外键：指向 PolymerType_Ref',
  `PolymerType_Legacy` varchar(50) DEFAULT NULL,
  `Percentage` decimal(7,4) DEFAULT NULL,
  `PolymerOther_Desc` varchar(255) DEFAULT NULL COMMENT 'Free-text description of the polymer(s) when PolymerID_Num is the Other reference polymer; NULL on every other row',
  `Method_PercentEstimate` tinytext DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MicroPolymerUniqueID`),
  KEY `FK_MicroPolymer_Micro` (`MicroInSample_Num`),
  KEY `FK_Micro_Polymer` (`PolymerID_Num`),
  CONSTRAINT `FK_Micro_Polymer` FOREIGN KEY (`PolymerID_Num`) REFERENCES `PolymerType_Ref` (`PolymerUniqueID`),
  CONSTRAINT `MicroplasticsPolymerDetails_ibfk_1` FOREIGN KEY (`MicroInSample_Num`) REFERENCES `MicroplasticsInSample` (`Micro_UniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `MicroplasticsColorDetails`
--

CREATE TABLE `MicroplasticsColorDetails` (
  `MicroColor_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `MicroInSample_Num` int(11) NOT NULL,
  `MicroColor_Num` int(11) NOT NULL,
  `MicroColor_Legacy` text NOT NULL,
  `MicroColorPercent` decimal(7,4) NOT NULL,
  `Method_PercentEstimate` tinytext DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MicroColor_UniqueID`),
  KEY `MicroInSample_Num` (`MicroInSample_Num`),
  KEY `FK_MicroColor_Color` (`MicroColor_Num`),
  CONSTRAINT `FK_MicroColor_Color` FOREIGN KEY (`MicroColor_Num`) REFERENCES `ColorType_Ref` (`ColorUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_MicroColor_Micro` FOREIGN KEY (`MicroInSample_Num`) REFERENCES `MicroplasticsInSample` (`Micro_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `MicroplasticsFormDetails`
--

CREATE TABLE `MicroplasticsFormDetails` (
  `MicroForm_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `MicroInSample_Num` int(11) NOT NULL,
  `MicroShape_Num` int(11) DEFAULT NULL,
  `MicroShape_Legacy` tinytext DEFAULT NULL,
  `MicroShape_Percent` decimal(7,4) DEFAULT NULL,
  `MicroTexture_Num` int(11) DEFAULT NULL,
  `MicroTexture_Legacy` tinytext DEFAULT NULL,
  `MicroTexture_Percent` decimal(7,4) DEFAULT NULL,
  `Method_PercentEstimate` tinytext DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MicroForm_UniqueID`),
  KEY `MicroInSample_Num` (`MicroInSample_Num`),
  KEY `FK_MicroForm_Shape` (`MicroShape_Num`),
  KEY `FK_MicroForm_Texture` (`MicroTexture_Num`),
  CONSTRAINT `FK_MicroForm_Shape` FOREIGN KEY (`MicroShape_Num`) REFERENCES `Form_Ref` (`FormUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_MicroForm_Texture` FOREIGN KEY (`MicroTexture_Num`) REFERENCES `Form_Ref` (`FormUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `MicroplasticsFormDetails_ibfk_1` FOREIGN KEY (`MicroInSample_Num`) REFERENCES `MicroplasticsInSample` (`Micro_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `MicroplasticsOpacityDetails`
--

CREATE TABLE `MicroplasticsOpacityDetails` (
  `MicroOpacityUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `MicroInSample_Num` int(11) NOT NULL,
  `MicroOpacity_Num` int(11) NOT NULL,
  `MicroOpacity_Legacy` text NOT NULL,
  `MicroOpacityPercent` decimal(7,4) NOT NULL,
  `Method_PercentEstimate` tinytext DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MicroOpacityUniqueID`),
  KEY `MicroInSample_Num` (`MicroInSample_Num`),
  KEY `MicroOpacity_Num` (`MicroOpacity_Num`),
  CONSTRAINT `MicroplasticsOpacityDetails_ibfk_1` FOREIGN KEY (`MicroInSample_Num`) REFERENCES `MicroplasticsInSample` (`Micro_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `MicroplasticsOpacityDetails_ibfk_2` FOREIGN KEY (`MicroOpacity_Num`) REFERENCES `Opacity_Ref` (`OpacityUniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `MicroplasticsSizeDetails`
--

CREATE TABLE `MicroplasticsSizeDetails` (
  `MicroplasticsSize_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `MicroInSample_Num` int(11) NOT NULL,
  `MicroSize_Num` int(11) NOT NULL,
  `MicroSize_Legacy` mediumtext NOT NULL,
  `MicroSizePercent` decimal(7,4) NOT NULL,
  `Method_PercentEstimate` tinytext DEFAULT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MicroplasticsSize_UniqueID`),
  KEY `MicroInSample_Num` (`MicroInSample_Num`),
  KEY `MicroSize_Num` (`MicroSize_Num`),
  CONSTRAINT `MicroplasticsSizeDetails_ibfk_1` FOREIGN KEY (`MicroInSample_Num`) REFERENCES `MicroplasticsInSample` (`Micro_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `MicroplasticsSizeDetails_ibfk_2` FOREIGN KEY (`MicroSize_Num`) REFERENCES `SizeClass_Ref` (`SizeUniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `FragmentsInSample`
--

CREATE TABLE `FragmentsInSample` (
  `Fragment_UniqueID` int(11) NOT NULL,
  `SampleDetails_Num` int(11) NOT NULL,
  `Mass_Debris_Total` decimal(12,4) DEFAULT NULL,
  `FragLargerThan5mm_Count` int(11) DEFAULT NULL COMMENT 'Count of items larger than 5mm in this sample (fragments and whole packaging together; purposes are recorded in FragmentsPurposes)',
  `PurposeKnown_Mass` decimal(10,0) DEFAULT NULL COMMENT 'The mass of items in the sample with a known purpose',
  `PurposeUnknown_Mass` decimal(10,0) DEFAULT NULL COMMENT 'The mass of items in the sample with a unknown purpose',
  `Method_Count_Num` int(11) DEFAULT NULL COMMENT 'Code for count estimation method',
  `Method_Count_Legacy` text DEFAULT NULL COMMENT 'Label of method at time of count',
  `Method_Desc` text DEFAULT NULL COMMENT 'IF Quantity method is "other" then describe it here',
  `Method_Polymer_Num` int(11) DEFAULT NULL,
  `Method_Polymer_Legacy` text DEFAULT NULL,
  `Method_Polymer_Other` text DEFAULT NULL,
  `PercentColor_Clear` int(11) DEFAULT NULL,
  `PercentColor_Op_Color` int(11) DEFAULT NULL,
  `PercentColor_Op_Dk` int(11) DEFAULT NULL,
  `PercentColor_Mixed` int(11) DEFAULT NULL,
  `PercentForm_Fiber` int(11) DEFAULT NULL,
  `PercentForm_Pellet` int(11) DEFAULT NULL,
  `PercentForm_Film` int(11) DEFAULT NULL,
  `PercentForm_Foam` int(11) DEFAULT NULL,
  `PercentForm_HardPlastic` int(11) DEFAULT NULL,
  `PercentForm_Other` int(11) DEFAULT NULL COMMENT 'Percentage of other form',
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`Fragment_UniqueID`),
  KEY `idx_fragments_sample` (`SampleDetails_Num`),
  KEY `Method_Num` (`Method_Count_Num`),
  KEY `Method` (`Method_Polymer_Num`),
  CONSTRAINT `FK_Frag_CountMethod` FOREIGN KEY (`Method_Count_Num`) REFERENCES `Methods_Ref` (`MethodsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Frag_PolymerMethod` FOREIGN KEY (`Method_Polymer_Num`) REFERENCES `Methods_Ref` (`MethodsUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_Frag_Sample` FOREIGN KEY (`SampleDetails_Num`) REFERENCES `SampleDetails` (`SampleUniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `FragmentsPolymerDetails`
--

CREATE TABLE `FragmentsPolymerDetails` (
  `FragPolymerUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `FragInSample_Num` int(11) NOT NULL,
  `PolymerID_Num` int(11) DEFAULT NULL COMMENT '外键：指向 PolymerType_Ref',
  `PolymerType_Legacy` varchar(50) DEFAULT NULL,
  `Percentage` decimal(7,4) DEFAULT NULL,
  `PolymerOther_Desc` varchar(255) DEFAULT NULL COMMENT 'Free-text description of the polymer(s) when PolymerID_Num is the Other reference polymer; NULL on every other row',
  `Method_PercentEstimate` tinytext NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`FragPolymerUniqueID`),
  KEY `FK_FragmentPolymer_Fragment` (`FragInSample_Num`),
  KEY `FK_Fragment_Polymer` (`PolymerID_Num`),
  CONSTRAINT `FK_Fragment_Polymer` FOREIGN KEY (`PolymerID_Num`) REFERENCES `PolymerType_Ref` (`PolymerUniqueID`),
  CONSTRAINT `FragmentsPolymerDetails_ibfk_1` FOREIGN KEY (`FragInSample_Num`) REFERENCES `FragmentsInSample` (`Fragment_UniqueID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `FragmentsColorDetails`
--

CREATE TABLE `FragmentsColorDetails` (
  `FragmentColor_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `FragInSample_Num` int(11) NOT NULL COMMENT 'Link to FragmentsInSample UniqueID',
  `FragColor_Num` int(11) NOT NULL COMMENT 'Link to ColorTypes 1-4',
  `FragColor_Legacy` text NOT NULL COMMENT 'ColorType name at time of data entry',
  `FragColorPercent` decimal(7,4) NOT NULL COMMENT 'Percent for that color type',
  `Method_PercentEstimate` tinytext NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`FragmentColor_UniqueID`),
  KEY `FragmentsInSampleNum` (`FragInSample_Num`),
  KEY `FragColor_Num` (`FragColor_Num`),
  CONSTRAINT `FK_FragColor_Color` FOREIGN KEY (`FragColor_Num`) REFERENCES `ColorType_Ref` (`ColorUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FK_FragColor_Fragment` FOREIGN KEY (`FragInSample_Num`) REFERENCES `FragmentsInSample` (`Fragment_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `FragmentsFormDetails`
--

CREATE TABLE `FragmentsFormDetails` (
  `FragForm_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `FragInSample_Num` int(11) NOT NULL,
  `FragForm_Num` int(11) NOT NULL,
  `FragForm_Legacy` text NOT NULL,
  `FragFormPercent` decimal(7,4) NOT NULL,
  `Method_PercentEstimate` tinytext NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`FragForm_UniqueID`),
  KEY `FragInSample_Num` (`FragInSample_Num`),
  KEY `FK_FragForm_Form` (`FragForm_Num`),
  CONSTRAINT `FK_FragForm_Form` FOREIGN KEY (`FragForm_Num`) REFERENCES `Form_Ref` (`FormUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FragmentsFormDetails_ibfk_1` FOREIGN KEY (`FragInSample_Num`) REFERENCES `FragmentsInSample` (`Fragment_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `FragmentsOpacityDetails`
--

CREATE TABLE `FragmentsOpacityDetails` (
  `FragOpacity_UniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `FragInSample_Num` int(11) NOT NULL,
  `FragOpacity_Num` int(11) NOT NULL,
  `FragOpacity_Legacy` text NOT NULL,
  `FragOpacityPercent` decimal(7,4) NOT NULL,
  `Method_PercentEstimate` tinytext NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`FragOpacity_UniqueID`),
  KEY `FragInSample_Num` (`FragInSample_Num`),
  KEY `FragOpacity_Num` (`FragOpacity_Num`),
  CONSTRAINT `FragmentsOpacityDetails_ibfk_1` FOREIGN KEY (`FragInSample_Num`) REFERENCES `FragmentsInSample` (`Fragment_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `FragmentsOpacityDetails_ibfk_2` FOREIGN KEY (`FragOpacity_Num`) REFERENCES `Opacity_Ref` (`OpacityUniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `FragmentsPurposes`
--

CREATE TABLE `FragmentsPurposes` (
  `FragPurposeUniqueID` int(11) NOT NULL AUTO_INCREMENT,
  `FragInSample_Num` int(11) NOT NULL,
  `Purpose_Num` int(11) NOT NULL COMMENT 'Purpose_Ref UniqueID',
  `Purpose_Legacy` text NOT NULL COMMENT 'Purpose_Code at time of data entry',
  `Percent_Purpose` decimal(7,4) NOT NULL COMMENT 'Percent of each purpose type in sample',
  `Method_PercentEstimate` tinytext NOT NULL,
  `DateEntered` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`FragPurposeUniqueID`),
  KEY `Purpose_Num` (`Purpose_Num`),
  KEY `FragInSample_ID` (`FragInSample_Num`),
  CONSTRAINT `FK_FragPurpose_Purpose` FOREIGN KEY (`Purpose_Num`) REFERENCES `Purpose_Ref` (`PurposeUniqueID`) ON UPDATE CASCADE,
  CONSTRAINT `FragmentsPurposes_ibfk_1` FOREIGN KEY (`FragInSample_Num`) REFERENCES `FragmentsInSample` (`Fragment_UniqueID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='For estimating percent of a fragment sample represented by each consumer purpose';

-- --------------------------------------------------------

-- End of schema: 40 tables, 430 reference rows.
