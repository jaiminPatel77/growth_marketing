import { TestBed } from '@angular/core/testing';
import { EnquiryService } from './enquiry.service';
import { AppsScriptBridgeService, BridgeError } from './apps-script-bridge.service';

describe('EnquiryService', () => {
  let service: EnquiryService;
  let bridgeSpy: {
    isConfigured: ReturnType<typeof vi.fn>;
    createRequestId: ReturnType<typeof vi.fn>;
    invoke: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    bridgeSpy = {
      isConfigured: vi.fn(() => true),
      createRequestId: vi.fn(() => 'enq_test_12345678'),
      invoke: vi.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        EnquiryService,
        { provide: AppsScriptBridgeService, useValue: bridgeSpy }
      ]
    });
    service = TestBed.inject(EnquiryService);
  });

  it('rejects submission when backend URL is not configured', async () => {
    bridgeSpy.isConfigured.mockReturnValue(false);
    const result = await service.submitEnquiry({
      name: 'Aarav Patel',
      phone: '9876543210'
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe('NOT_CONFIGURED');
    expect(bridgeSpy.invoke).not.toHaveBeenCalled();
  });

  it('normalizes phone and confirms server-saved enquiry', async () => {
    bridgeSpy.invoke.mockResolvedValue({
      ok: true,
      enquiryId: 'GMS-20261129-ABC123',
      submittedAt: '2026-11-29 12:40:00 IST',
      message: 'Thank you! Your enquiry has been saved.'
    });

    const result = await service.submitEnquiry({
      name: '  Aarav Patel  ',
      phone: '9876543210',
      email: '',
      business: '',
      service: '',
      message: ''
    });

    expect(result.ok).toBe(true);
    expect(result.enquiryId).toBe('GMS-20261129-ABC123');
    expect(bridgeSpy.invoke).toHaveBeenCalledWith(
      'submitEnquiry',
      expect.objectContaining({
        name: 'Aarav Patel',
        phone: '+91 98765 43210',
        email: '',
        business: '',
        service: '',
        message: ''
      }),
      'enq_test_12345678'
    );
  });

  it('does not claim success if server fails to confirm enquiryId', async () => {
    bridgeSpy.invoke.mockResolvedValue({
      ok: false,
      code: 'PERMISSION_ERROR',
      error: 'Spreadsheet permission denied.'
    });

    const result = await service.submitEnquiry({
      name: 'Aarav Patel',
      phone: '+91 98765 43210'
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe('PERMISSION_ERROR');
    expect(result.message).toContain('permission denied');
  });

  it('returns clear error when bridge throws BridgeError', async () => {
    bridgeSpy.invoke.mockRejectedValue(
      new BridgeError('REQUEST_TIMEOUT', 'The request took too long to respond.')
    );

    const result = await service.submitEnquiry({
      name: 'Aarav Patel',
      phone: '+919876543210'
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe('REQUEST_TIMEOUT');
  });
});

