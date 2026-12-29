<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

namespace local_quicknote\output;

/**
 * Class exporter for QuickNote.
 *
 * Handles the logic for exporting notes to different formats (PDF, Markdown).
 *
 * @package    local_quicknote
 * @copyright  2026 Matheus Mathias
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class exporter {
    /**
     * Generates a PDF file string from a recordset of notes.
     *
     * @param \moodle_recordset $rs The recordset containing note records.
     * @return string The binary PDF data.
     */
    public static function export_to_pdf(\moodle_recordset $rs): string {
        global $CFG;
        require_once($CFG->libdir . '/pdflib.php');

        $isrtl = right_to_left();
        $timealign = $isrtl ? 'left' : 'right';

        $pdf = new \pdf();
        $pdf->setPrintHeader(false);
        $pdf->setPrintFooter(true);
        $pdf->setRTL($isrtl);
        $pdf->AddPage();
        $pdf->SetFont(self::get_pdf_base_font(), '', 12);

        $title = self::apply_cjk_fonts(get_string('notescenter', 'local_quicknote'));
        $pdf->writeHTML('<h2 style="margin-bottom: 16px;">' . $title . '</h2>', true, false, true, false, '');

        if (!$rs->valid()) {
            $empty = self::apply_cjk_fonts(get_string('note:empty', 'local_quicknote'));
            $pdf->writeHTML('<p>' . $empty . '</p>', true, false, true, false, '');
        } else {
            $currentcourseid = null;
            $viewintext = self::apply_cjk_fonts(get_string('note:viewintext', 'local_quicknote'));

            foreach ($rs as $record) {
                if (empty(trim($record->content)) && empty(trim($record->quote))) {
                    continue;
                }

                $html = '';

                if ($currentcourseid !== $record->courseid) {
                    if ($record->courseid == SITEID) {
                        $coursefullname = get_string('general_notes', 'local_quicknote');
                    } else {
                        $coursefullname = format_string(
                            $record->coursefullname,
                            true,
                            [
                                'context' => \context_course::instance($record->courseid),
                            ]
                        );
                    }

                    $html .= '<h3 style="color: #0056b3; margin-top: 25px; border-bottom: 1px solid #eee;">'
                        . self::apply_cjk_fonts($coursefullname)
                        . '</h3>';

                    $currentcourseid = $record->courseid;
                }

                $timeupdated = self::apply_cjk_fonts(
                    userdate($record->timemodified, get_string('strftimedatetimeshort', 'langconfig'))
                );
                $content = self::apply_cjk_fonts(format_text($record->content, FORMAT_PLAIN));
                $contentrtl = !$isrtl && self::is_rtl_text($record->content);
                $contentattr = $contentrtl ? ' dir="rtl" style="text-align: right;"' : '';

                $html .= '<p style="text-align: ' . $timealign . ';"><small><i>' . $timeupdated . '</i></small></p>';

                if (!empty($record->quote)) {
                    $quote = self::apply_cjk_fonts(format_text($record->quote, FORMAT_PLAIN));
                    $quotertl = !$isrtl && self::is_rtl_text($record->quote);
                    $quotestyle = 'margin-bottom: 4px; color: #555;' . ($quotertl ? ' text-align: right;' : '');
                    $quotedir = $quotertl ? ' dir="rtl"' : '';
                    $html .= '<blockquote' . $quotedir . ' style="' . $quotestyle . '"><i>' . $quote . '</i>';
                    $cleanquoteurl = \local_quicknote\util::clean_url($record->quoteurl, true, false);
                    if ($cleanquoteurl !== null) {
                        $html .= '<br><small><a href="'
                            . s($cleanquoteurl)
                            . '">'
                            . $viewintext
                            . '</a></small>';
                    }
                    $html .= '</blockquote><br>';
                } else {
                    $cleanurl = \local_quicknote\util::clean_url($record->url, true, true);
                    if ($cleanurl !== null) {
                        $html .= '<p style="margin-bottom: 4px;"><small><a href="'
                            . s($cleanurl)
                            . '" style="color: #6c757d; text-decoration: none;">'
                            . $viewintext
                            . '</a></small></p>';
                    }
                }
                $html .= '<p' . $contentattr . '>' . $content . '</p>';
                $html .= '<hr style="color: #f8f9fa;">';

                $pdf->writeHTML($html, true, false, true, false, '');
            }
        }

        $rs->close();

        // Return the PDF document as a string so it can be tested or output by the caller.
        return $pdf->Output('my_quicknotes.pdf', 'S');
    }

    /**
     * Resolves the base Unicode font family to use for PDF exports.
     *
     * Uses Moodle's configured PDF_DEFAULT_FONT (which defaults to FreeSerif — the broadest
     * bundled Unicode font in Moodle Core, including Arabic/Hebrew/Latin/Cyrillic/Greek/Indic).
     *
     * @return string Font family name for TCPDF.
     */
    private static function get_pdf_base_font(): string {
        if (defined('PDF_DEFAULT_FONT')) {
            $configured = strtolower((string) PDF_DEFAULT_FONT);
            $corefonts = ['helvetica', 'times', 'courier'];
            if ($configured !== '' && !in_array($configured, $corefonts, true)) {
                return $configured;
            }
        }
        return 'freeserif';
    }

    /**
     * Wraps CJK, Japanese Kana, and Korean Hangul text runs in inline font spans using
     * TCPDF CID-0 fonts bundled with Moodle Core, while leaving HTML tags and other scripts untouched.
     *
     * @param string $html HTML fragment to process.
     * @return string HTML fragment with CJK font spans applied.
     */
    public static function apply_cjk_fonts(string $html): string {
        $cjkdetect = '/[\x{1100}-\x{11FF}\x{3000}-\x{31FF}\x{3400}-\x{4DBF}'
            . '\x{4E00}-\x{9FFF}\x{AC00}-\x{D7AF}\x{F900}-\x{FAFF}\x{FF00}-\x{FFEF}]/u';
        if (!preg_match($cjkdetect, $html)) {
            return $html;
        }

        $parts = preg_split('/(<[^>]+>)/u', $html, -1, PREG_SPLIT_DELIM_CAPTURE);
        if ($parts === false) {
            return $html;
        }

        $pattern = '/([\x{1100}-\x{11FF}\x{3130}-\x{318F}\x{AC00}-\x{D7AF}]+)'
            . '|([\x{3000}-\x{30FF}\x{31F0}-\x{31FF}\x{3400}-\x{4DBF}'
            . '\x{4E00}-\x{9FFF}\x{F900}-\x{FAFF}\x{FF00}-\x{FFEF}]+)/u';

        foreach ($parts as $index => $segment) {
            if ($segment === '' || $segment[0] === '<') {
                continue;
            }
            if (!preg_match($cjkdetect, $segment)) {
                continue;
            }

            if (preg_match('/[\x{3040}-\x{30FF}\x{31F0}-\x{31FF}]/u', $segment)) {
                $cjkfont = 'kozgopromedium';
            } else if (current_language() === 'zh_tw') {
                $cjkfont = 'msungstdlight';
            } else {
                $cjkfont = 'stsongstdlight';
            }

            $parts[$index] = preg_replace_callback(
                $pattern,
                static function (array $matches) use ($cjkfont): string {
                    if (!empty($matches[1])) {
                        return '<span style="font-family: hysmyeongjostdmedium;">' . $matches[1] . '</span>';
                    }
                    return '<span style="font-family: ' . $cjkfont . ';">' . $matches[2] . '</span>';
                },
                $segment
            );
        }

        return implode('', $parts);
    }

    /**
     * Checks whether the first strong directional character in a text string is RTL (Arabic, Hebrew, etc.).
     *
     * @param string|null $text Plain text to inspect.
     * @return bool True if the text begins with an RTL script character.
     */
    public static function is_rtl_text(?string $text): bool {
        if ($text === null || $text === '') {
            return false;
        }
        $pattern = '/([\x{0590}-\x{08FF}\x{FB1D}-\x{FDFF}\x{FE70}-\x{FEFF}])'
            . '|([A-Za-z\x{00C0}-\x{024F}\x{0370}-\x{052F}\x{0900}-\x{0E7F}'
            . '\x{1100}-\x{11FF}\x{3040}-\x{30FF}\x{3400}-\x{4DBF}\x{4E00}-\x{9FFF}\x{AC00}-\x{D7AF}])/u';
        if (preg_match($pattern, $text, $matches)) {
            return !empty($matches[1]);
        }
        return false;
    }

    /**
     * Generates a Markdown file string from a recordset of notes.
     *
     * @param \moodle_recordset $rs The recordset containing note records.
     * @return string The Markdown string.
     */
    public static function export_to_md(\moodle_recordset $rs): string {
        $md = "# " . get_string('notescenter', 'local_quicknote') . "\n\n";

        if (!$rs->valid()) {
            $md .= get_string('note:empty', 'local_quicknote') . "\n";
        } else {
            $currentcourseid = null;

            foreach ($rs as $record) {
                if (empty(trim($record->content)) && empty(trim($record->quote))) {
                    continue;
                }

                if ($currentcourseid !== $record->courseid) {
                    if ($record->courseid == SITEID) {
                        $coursefullname = get_string('general_notes', 'local_quicknote');
                    } else {
                        $coursefullname = format_string(
                            $record->coursefullname,
                            true,
                            [
                                'context' => \context_course::instance($record->courseid),
                                'escape' => false,
                            ]
                        );
                    }

                    $md .= "## " . $coursefullname . "\n\n";
                    $currentcourseid = $record->courseid;
                }

                $timeupdated = userdate($record->timemodified, get_string('strftimedatetimeshort', 'langconfig'));
                $content = (string) $record->content;

                $md .= "**" . $timeupdated . "**\n";

                if (!empty($record->quote)) {
                    $quote = (string) $record->quote;
                    $md .= "> " . str_replace("\n", "\n> ", $quote) . "\n";
                    $cleanquoteurl = \local_quicknote\util::clean_url($record->quoteurl, true, false);
                    if ($cleanquoteurl !== null) {
                        $md .= "> [_" . get_string('note:viewintext', 'local_quicknote') . "_](" .
                            s($cleanquoteurl) . ")\n";
                    }
                    $md .= "\n";
                } else {
                    $cleanurl = \local_quicknote\util::clean_url($record->url, true, true);
                    if ($cleanurl !== null) {
                        $md .= "[_" . get_string('note:viewintext', 'local_quicknote') . "_](" .
                            s($cleanurl) . ")\n\n";
                    } else {
                        $md .= "\n";
                    }
                }
                $md .= $content . "\n\n";
                $md .= "---\n\n";
            }
        }
        $rs->close();

        return $md;
    }
}
