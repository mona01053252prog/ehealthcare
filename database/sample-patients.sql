-- Du lieu benh nhan mau cho eHealthCare (MySQL 8 / MySQL Workbench).
-- Database se duoc tao neu chua co. Chay API mot lan truoc khi them du lieu
-- benh nhan de EF Core tao cac bang va seed danh muc bao hiem.
-- Script co the chay lai: khong tao trung ma the hoac ho so suc khoe.

CREATE DATABASE IF NOT EXISTS `ehealthcare`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
USE ehealthcare;
SET NAMES utf8mb4;

START TRANSACTION;

INSERT INTO `Patients`
    (`CardCode`, `FullName`, `DateOfBirth`, `Gender`, `Address`, `Phone`,
     `FamilyPhone`, `InsuranceTypeId`, `CardExpiry`)
SELECT
    demo.`CardCode`,
    demo.`FullName`,
    demo.`DateOfBirth`,
    demo.`Gender`,
    demo.`Address`,
    demo.`Phone`,
    demo.`FamilyPhone`,
    insurance.`Id`,
    demo.`CardExpiry`
FROM (
    SELECT 'BH1001' AS `CardCode`, 'Nguyễn Minh Anh' AS `FullName`, DATE '2015-04-12' AS `DateOfBirth`, 1 AS `Gender`,
        '12 Nguyễn Trãi, Quận 1, TP.HCM' AS `Address`, '0902001001' AS `Phone`, '0912001001' AS `FamilyPhone`,
        'Bảo hiểm loại 1' AS `InsuranceName`, DATE '2030-12-31' AS `CardExpiry`
    UNION ALL SELECT 'BH1002', 'Trần Quốc Bảo', DATE '1990-08-21', 0,
        '25 Lê Lợi, Quận 1, TP.HCM', '0902001002', '0912001002', 'Bảo hiểm loại 2', DATE '2030-06-30'
    UNION ALL SELECT 'BH1003', 'Lê Thu Hà', DATE '1985-02-05', 1,
        '18 Hai Bà Trưng, Quận 3, TP.HCM', '0902001003', '0912001003', 'Bảo hiểm loại 1', NULL
    UNION ALL SELECT 'BH1004', 'Phạm Gia Huy', DATE '2008-11-13', 0,
        '41 Cách Mạng Tháng 8, Quận 10, TP.HCM', '0902001004', '0912001004', 'Bảo hiểm loại 2', DATE '2028-03-31'
    UNION ALL SELECT 'BH1005', 'Võ Thị Ngọc', DATE '1960-06-17', 1,
        '9 Phan Xích Long, Phú Nhuận, TP.HCM', '0902001005', '0912001005', 'Bảo hiểm loại 1', DATE '2029-01-31'
    UNION ALL SELECT 'BH1006', 'Đặng Văn Khoa', DATE '1952-01-08', 0,
        '77 Nguyễn Oanh, Gò Vấp, TP.HCM', '0902001006', '0912001006', 'Bảo hiểm loại 2', DATE '2030-09-30'
    UNION ALL SELECT 'BH1007', 'Bùi Khánh Linh', DATE '2000-07-25', 1,
        '30 Võ Văn Tần, Quận 3, TP.HCM', '0902001007', '0912001007', 'Bảo hiểm loại 1', DATE '2020-01-01'
    UNION ALL SELECT 'BH1008', 'Hoàng Đức Thịnh', DATE '1978-12-02', 0,
        '5 Nguyễn Văn Cừ, Quận 5, TP.HCM', '0902001008', '0912001008', 'Bảo hiểm loại 2', DATE '2027-12-31'
    UNION ALL SELECT 'BH1009', 'Đỗ Mỹ Duyên', DATE '1995-03-19', 1,
        '66 Trường Sơn, Tân Bình, TP.HCM', '0902001009', '0912001009', 'Bảo hiểm loại 1', NULL
    UNION ALL SELECT 'BH1010', 'Nguyễn Thanh Tùng', DATE '1988-09-14', 0,
        '102 Điện Biên Phủ, Bình Thạnh, TP.HCM', '0902001010', '0912001010', 'Bảo hiểm loại 2', DATE '2030-05-31'
    UNION ALL SELECT 'BH1011', 'Phạm Ngọc Mai', DATE '1948-10-30', 1,
        '14 Ba Tháng Hai, Quận 10, TP.HCM', '0902001011', '0912001011', 'Bảo hiểm loại 1', DATE '2029-10-31'
    UNION ALL SELECT 'BH1012', 'Lý Hoàng Nam', DATE '2018-05-06', 0,
        '23 Âu Cơ, Tân Phú, TP.HCM', '0902001012', '0912001012', 'Bảo hiểm loại 2', DATE '2030-12-31'
    UNION ALL SELECT 'BH1013', 'Trương Thu Phương', DATE '1970-04-22', 1,
        '8 Nguyễn Thị Minh Khai, Quận 1, TP.HCM', '0902001013', '0912001013', 'Bảo hiểm loại 1', DATE '2028-08-31'
    UNION ALL SELECT 'BH1014', 'Cao Minh Trí', DATE '2004-01-16', 0,
        '55 Quang Trung, Gò Vấp, TP.HCM', '0902001014', '0912001014', 'Bảo hiểm loại 2', DATE '2030-02-28'
    UNION ALL SELECT 'BH1015', 'Huỳnh Thị Bích', DATE '1939-07-11', 1,
        '3 Tôn Thất Tùng, Quận 1, TP.HCM', '0902001015', '0912001015', 'Bảo hiểm loại 1', DATE '2027-07-31'
    UNION ALL SELECT 'BH1016', 'Mai Tuấn Kiệt', DATE '1999-11-09', 0,
        '91 Phạm Văn Đồng, Thủ Đức, TP.HCM', '0902001016', '0912001016', 'Bảo hiểm loại 2', DATE '2030-11-30'
) AS demo
JOIN `InsuranceTypes` AS insurance ON insurance.`Name` = demo.`InsuranceName`
WHERE NOT EXISTS (
    SELECT 1 FROM `Patients` AS existing WHERE existing.`CardCode` = demo.`CardCode`
);

INSERT INTO `HealthRecords`
    (`PatientId`, `BloodType`, `Rh`, `WeightKg`, `HeightCm`, `HeartRate`, `UpdatedOn`)
SELECT
    patient.`Id`,
    demo.`BloodType`,
    demo.`Rh`,
    demo.`WeightKg`,
    demo.`HeightCm`,
    demo.`HeartRate`,
    CURRENT_DATE()
FROM (
    SELECT 'BH1001' AS `CardCode`, 'O' AS `BloodType`, 0 AS `Rh`, 32.5 AS `WeightKg`, 142.0 AS `HeightCm`, 88 AS `HeartRate`
    UNION ALL SELECT 'BH1002', 'A', 0, 68.0, 172.0, 72
    UNION ALL SELECT 'BH1003', 'B', 1, 54.0, 158.0, 76
    UNION ALL SELECT 'BH1004', 'AB', 0, 61.0, 168.0, 80
    UNION ALL SELECT 'BH1005', 'O', 1, 58.0, 155.0, 74
    UNION ALL SELECT 'BH1006', 'A', 0, 73.0, 169.0, 78
    UNION ALL SELECT 'BH1007', 'B', 0, 50.0, 160.0, 70
    UNION ALL SELECT 'BH1008', 'AB', 1, 82.0, 176.0, 84
    UNION ALL SELECT 'BH1009', 'O', 0, 57.0, 162.0, 72
    UNION ALL SELECT 'BH1010', 'A', 1, 76.0, 174.0, 79
    UNION ALL SELECT 'BH1011', 'B', 0, 52.0, 150.0, 82
    UNION ALL SELECT 'BH1012', 'AB', 0, 24.0, 120.0, 92
    UNION ALL SELECT 'BH1013', 'O', 1, 63.0, 157.0, 75
    UNION ALL SELECT 'BH1014', 'A', 0, 67.0, 178.0, 68
    UNION ALL SELECT 'BH1015', 'B', 1, 49.0, 148.0, 86
    UNION ALL SELECT 'BH1016', 'AB', 0, 71.0, 170.0, 73
) AS demo
JOIN `Patients` AS patient ON patient.`CardCode` = demo.`CardCode`
WHERE NOT EXISTS (
    SELECT 1 FROM `HealthRecords` AS existing WHERE existing.`PatientId` = patient.`Id`
);

COMMIT;

-- Kiem tra danh sach the mau va tinh trang the.
SELECT
    patient.`CardCode`,
    patient.`FullName`,
    patient.`DateOfBirth`,
    patient.`Gender`,
    insurance.`Name` AS `Insurance`,
    patient.`CardExpiry`,
    CASE
        WHEN patient.`CardExpiry` IS NULL THEN 'Không thời hạn'
        WHEN patient.`CardExpiry` < CURRENT_DATE() THEN 'Đã hết hạn'
        ELSE 'Còn hạn'
    END AS `CardStatus`,
    health.`BloodType`,
    health.`Rh`,
    health.`WeightKg`,
    health.`HeightCm`,
    health.`HeartRate`
FROM `Patients` AS patient
JOIN `InsuranceTypes` AS insurance ON insurance.`Id` = patient.`InsuranceTypeId`
LEFT JOIN `HealthRecords` AS health ON health.`PatientId` = patient.`Id`
WHERE patient.`CardCode` BETWEEN 'BH1001' AND 'BH1016'
ORDER BY patient.`CardCode`;
