-- Generate 200 synthetic demo patient records for MySQL 8 / MySQL Workbench.
-- Run the API once first so EF Core creates the schema and insurance types.
-- Safe to run again: creates canonical card codes BH0008-BH0207.

CREATE DATABASE IF NOT EXISTS `ehealthcare`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
USE `ehealthcare`;
SET NAMES utf8mb4;

DROP TEMPORARY TABLE IF EXISTS `_sample_patient_numbers`;
CREATE TEMPORARY TABLE `_sample_patient_numbers` (
    `n` INT NOT NULL PRIMARY KEY
);

INSERT INTO `_sample_patient_numbers` (`n`)
SELECT hundreds.`n` * 100 + tens.`n` * 10 + ones.`n` + 1
FROM (
    SELECT 0 AS `n` UNION ALL SELECT 1
) AS hundreds
CROSS JOIN (
    SELECT 0 AS `n` UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
) AS tens
CROSS JOIN (
    SELECT 0 AS `n` UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
) AS ones
WHERE hundreds.`n` * 100 + tens.`n` * 10 + ones.`n` < 200;

START TRANSACTION;

-- Migrate rows created by the earlier version (BH2001-BH2200) without changing their history.
-- The matching generated phone number ensures unrelated patient records are never renamed.
UPDATE `Patients` AS legacy
JOIN `_sample_patient_numbers` AS sample
    ON legacy.`CardCode` = CONCAT('BH', LPAD(2000 + sample.`n`, 4, '0'))
LEFT JOIN `Patients` AS canonical
    ON canonical.`CardCode` = CONCAT('BH', LPAD(IF(sample.`n` <= 7, 200 + sample.`n`, sample.`n`), 4, '0'))
SET legacy.`CardCode` = CONCAT('BH', LPAD(IF(sample.`n` <= 7, 200 + sample.`n`, sample.`n`), 4, '0'))
WHERE legacy.`Phone` = CONCAT('0903', LPAD(sample.`n`, 6, '0'))
  AND canonical.`Id` IS NULL;

UPDATE `Patients` AS patient
JOIN `_sample_patient_numbers` AS sample
    ON patient.`Phone` = CONCAT('0903', LPAD(sample.`n`, 6, '0'))
SET patient.`FullName` = CONCAT(
    ELT(1 + MOD(sample.`n` - 1, 10), 'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng',
        'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'),
    ' ',
    ELT(1 + MOD(FLOOR((sample.`n` - 1) / 10), 10), 'Văn', 'Thị', 'Minh', 'Ngọc',
        'Quốc', 'Thu', 'Hữu', 'Thanh', 'Gia', 'Bảo'),
    ' ',
    ELT(1 + MOD(FLOOR((sample.`n` - 1) / 100), 10), 'An', 'Bình', 'Châu', 'Dũng',
        'Hà', 'Huy', 'Lan', 'Minh', 'Nga', 'Phúc')
)
WHERE patient.`CardCode` = CONCAT('BH', LPAD(IF(sample.`n` <= 7, 200 + sample.`n`, sample.`n`), 4, '0'))
   OR patient.`CardCode` = CONCAT('BH', LPAD(2000 + sample.`n`, 4, '0'));

INSERT INTO `Patients`
    (`CardCode`, `FullName`, `DateOfBirth`, `Gender`, `Address`, `Phone`,
     `FamilyPhone`, `InsuranceTypeId`, `CardExpiry`)
SELECT
    CONCAT('BH', LPAD(IF(sample.`n` <= 7, 200 + sample.`n`, sample.`n`), 4, '0')),
    CONCAT(
        ELT(1 + MOD(sample.`n` - 1, 10), 'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng',
            'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'),
        ' ',
        ELT(1 + MOD(FLOOR((sample.`n` - 1) / 10), 10), 'Văn', 'Thị', 'Minh', 'Ngọc',
            'Quốc', 'Thu', 'Hữu', 'Thanh', 'Gia', 'Bảo'),
        ' ',
        ELT(1 + MOD(FLOOR((sample.`n` - 1) / 100), 10), 'An', 'Bình', 'Châu', 'Dũng',
            'Hà', 'Huy', 'Lan', 'Minh', 'Nga', 'Phúc')
    ),
    DATE_ADD(DATE '1950-01-01', INTERVAL MOD(sample.`n` * 97, 25000) DAY),
    MOD(sample.`n`, 2),
    CONCAT(
        10 + MOD(sample.`n` * 13, 990), ' ',
        ELT(1 + MOD(sample.`n` - 1, 10), 'Nguyễn Trãi', 'Lê Lợi', 'Hai Bà Trưng',
            'Cách Mạng Tháng Tám', 'Phan Xích Long', 'Nguyễn Oanh', 'Trần Hưng Đạo',
            'Điện Biên Phủ', 'Võ Văn Tần', 'Phạm Văn Đồng'),
        ', ',
        ELT(1 + MOD(sample.`n` - 1, 8), 'Quận 1', 'Quận 3', 'Quận 5', 'Quận 10',
            'Tân Bình', 'Bình Thạnh', 'Gò Vấp', 'Thủ Đức'),
        ', TP.HCM'
    ),
    CONCAT('0903', LPAD(sample.`n`, 6, '0')),
    CONCAT('0913', LPAD(sample.`n`, 6, '0')),
    insurance.`Id`,
    CASE
        WHEN MOD(sample.`n`, 10) = 0 THEN DATE_SUB(CURRENT_DATE(), INTERVAL 365 DAY)
        WHEN MOD(sample.`n`, 10) = 1 THEN NULL
        ELSE DATE_ADD(CURRENT_DATE(), INTERVAL (180 + MOD(sample.`n` * 31, 1000)) DAY)
    END
FROM `_sample_patient_numbers` AS sample
JOIN `InsuranceTypes` AS insurance
    ON insurance.`Name` = ELT(1 + MOD(sample.`n` - 1, 2), 'Bảo hiểm loại 1', 'Bảo hiểm loại 2')
WHERE NOT EXISTS (
    SELECT 1
    FROM `Patients` AS existing
    WHERE existing.`CardCode` = CONCAT('BH', LPAD(IF(sample.`n` <= 7, 200 + sample.`n`, sample.`n`), 4, '0'))
);

INSERT INTO `HealthRecords`
    (`PatientId`, `BloodType`, `Rh`, `WeightKg`, `HeightCm`, `HeartRate`, `UpdatedOn`)
SELECT
    patient.`Id`,
    ELT(1 + MOD(sample.`n` - 1, 4), 'O', 'A', 'B', 'AB'),
    MOD(FLOOR((sample.`n` - 1) / 4), 2),
    40 + MOD(sample.`n` * 7, 61),
    145 + MOD(sample.`n` * 11, 61),
    60 + MOD(sample.`n` * 3, 51),
    CURRENT_DATE()
FROM `_sample_patient_numbers` AS sample
JOIN `Patients` AS patient
    ON patient.`CardCode` = CONCAT('BH', LPAD(IF(sample.`n` <= 7, 200 + sample.`n`, sample.`n`), 4, '0'))
WHERE NOT EXISTS (
    SELECT 1
    FROM `HealthRecords` AS existing
    WHERE existing.`PatientId` = patient.`Id`
);

COMMIT;
DROP TEMPORARY TABLE `_sample_patient_numbers`;

-- Verify the generated sample set.
SELECT COUNT(*) AS `SamplePatientCount`
FROM `Patients`
WHERE `CardCode` BETWEEN 'BH0008' AND 'BH0207';
