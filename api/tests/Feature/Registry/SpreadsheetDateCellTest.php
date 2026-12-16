<?php

declare(strict_types=1);

namespace Tests\Feature\Registry;

use App\Domain\Registry\Imports\ImportRowValidator;
use App\Domain\Registry\Imports\SpreadsheetReader;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xls;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * A birth date typed into Excel is a number with a date format on it. Reading the number
 * without the format lost the date of birth of every person in such a file.
 */
class SpreadsheetDateCellTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, array{string}> */
    public static function extensions(): array
    {
        return ['xlsx' => ['xlsx'], 'xls' => ['xls']];
    }

    /** @return list<array{number: int, values: array<string, string>}> */
    private function rowsOf(string $extension, int $calendar = Date::CALENDAR_WINDOWS_1900): array
    {
        $before = Date::getExcelCalendar();
        $path = tempnam(sys_get_temp_dir(), 'dates').'.'.$extension;

        try {
            Date::setExcelCalendar($calendar);
            $book = new Spreadsheet;
            $book->setExcelCalendar($calendar);
            $sheet = $book->getActiveSheet();
            $sheet->fromArray([
                ['First Name', 'Last Name', 'Phone', 'NIN', 'Date of Birth', 'Age'],
                ['Ada', 'Okoye', '08031234567', null, Date::PHPToExcel(new \DateTimeImmutable('1978-05-17')), 28627],
                ['Bala', 'Sule', '08031234568', null, '12/03/1995', 31],
            ]);
            $sheet->setCellValue('D2', 22200000011);
            // The whole column is formatted, well past the last person, as real files are.
            $sheet->getStyle('E2:E400')->getNumberFormat()->setFormatCode('dd/mm/yyyy');
            ($extension === 'xlsx' ? new Xlsx($book) : new Xls($book))->save($path);
            Date::setExcelCalendar(Date::CALENDAR_WINDOWS_1900);

            return app(SpreadsheetReader::class)->read($path, $extension)['rows'];
        } finally {
            Date::setExcelCalendar($before);
            @unlink($path);
        }
    }

    #[DataProvider('extensions')]
    public function test_a_date_cell_is_read_as_a_date_and_other_numbers_are_left_alone(string $extension): void
    {
        $rows = $this->rowsOf($extension);

        $this->assertCount(2, $rows);
        $this->assertSame('1978-05-17', $rows[0]['values']['date_of_birth']);
        $this->assertSame('22200000011', $rows[0]['values']['nin']);
        // The same number without a date format is just a number.
        $this->assertSame('28627', $rows[0]['values']['age']);
        // A date typed as text still goes to the day-first parser as written.
        $this->assertSame('12/03/1995', $rows[1]['values']['date_of_birth']);
    }

    public function test_a_file_made_on_the_1904_calendar_gives_the_same_day(): void
    {
        $rows = $this->rowsOf('xlsx', Date::CALENDAR_MAC_1904);

        $this->assertSame('1978-05-17', $rows[0]['values']['date_of_birth']);
    }

    public function test_the_birth_date_survives_row_validation(): void
    {
        $result = app(ImportRowValidator::class)->validate($this->rowsOf('xlsx')[0]['values']);

        $this->assertSame('1978-05-17', $result['payload']['date_of_birth']);
        $this->assertNotContains('date_of_birth', array_column($result['dropped_fields'], 'field'));
    }
}
